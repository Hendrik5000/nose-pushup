import assert from "node:assert/strict";
import {
  conversations,
  deliver,
  matches,
  target,
  transcript,
  validImage,
  writable,
} from "./nexus-data.js";
const id = "11111111-1111-4111-8111-111111111111";
const uid = "22222222-2222-4222-8222-222222222222";
const room = { room_id: id, kind: "room" },
  dm = { conversation_id: id, kind: "dm", is_friend: true };
const group = { conversation_id: id, kind: "group", role: "member" };
const first = {
  id: "a",
  content: "Hallo",
  room_id: id,
  conversation_id: null,
  user_id: uid,
  created_at: "2027-01-03T00:00:00Z",
  attachment_url: uid + "/room-" + id + "/" + uid + ".jpg",
};
const second = { ...first, id: "b", reply_to_id: "a", content: "Hi" };
assert.ok(validImage(room, first));
assert.ok(!validImage(dm, first));
assert.ok(!validImage(room, { ...first, user_id: id }));
assert.ok(!validImage(room, { ...first, attachment_url: "https://example.invalid/x.jpg" }));
assert.ok(writable(group));
assert.ok(!writable({ ...group, role: "other" }));
assert.ok(!writable({ ...dm, is_friend: false }));
assert.ok(!matches(dm, first));
assert.throws(() => target({ ...dm, room_id: id }));
const db = {
  rpc: async (name) => ({
    data: {
      my_groups: [group, { ...group, role: "invalid" }],
      get_my_dms: [dm],
      get_chat_display_names: [{ user_id: uid, display_name: "Ada" }],
    }[name],
  }),
  from(name) {
    const data = {
      rooms: [{ id, name: "Sport" }],
      messages: [second, first, { ...first, room_id: null, conversation_id: id }],
      message_reactions: [{ message_id: "b", emoji: "👏", user_id: uid }],
    }[name];
    return {
      data,
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      is() {
        return this;
      },
      in() {
        return this;
      },
      limit() {
        return this;
      },
      insert: async () => ({ error: Error("Lost response") }),
      maybeSingle: async () => ({ data: first }),
    };
  },
};
const chats = await conversations(db);
assert.deepEqual(
  chats.data.map((c) => c.kind),
  ["dm", "group", "room"],
);
const messages = await transcript(db, room);
assert.equal(messages.data.length, 2);
assert.equal(messages.data[0].quote, "Hallo");
assert.equal(messages.data[0].name, "Ada");
assert.equal(messages.data[0].reactions[0].emoji, "👏");
await deliver(db, room, first);
await assert.rejects(deliver(db, room, { ...first, content: "changed" }));
await assert.rejects(deliver(db, dm, first));
console.log("Nexus checks passed");
import { friends, startConversation } from "./nexus-data.js";
let calls = 0;
const friendDb = {
  auth: { getSession: async () => ({ data: { session: { user: { id: uid } } } }) },
  from() {
    return {
      select() {
        return this;
      },
      or() {
        return this;
      },
      eq() {
        return {
          data: [
            { status: "accepted", requester_id: uid, addressee_id: id },
            { status: "pending", requester_id: uid, addressee_id: "ignored" },
          ],
        };
      },
      in(column, ids) {
        assert.deepEqual(ids, [id]);
        return { data: [{ id, display_name: "Ada" }] };
      },
    };
  },
  rpc: async (name, args) => {
    calls++;
    assert.ok(name === "create_group" ? args.p_members[0] === id : args.p_other === id);
    return { data: id };
  },
};
const contacts = await friends(friendDb, uid);
assert.equal(contacts.length, 1);
assert.equal((await startConversation(friendDb, uid, contacts, [id], null)).kind, "dm");
assert.equal((await startConversation(friendDb, uid, contacts, [id, id], "Team")).members, 2);
await assert.rejects(startConversation(friendDb, uid, contacts, [uid], "Team"));
await assert.rejects(startConversation(friendDb, uid, contacts, ["ignored"], "Team"));
await assert.rejects(startConversation(friendDb, uid, contacts, [id], "  "));
await assert.rejects(startConversation(friendDb, "other", contacts, [id], null));
assert.equal(calls, 2);
console.log("Friend and group checks passed");
import { inboxWithPreviews } from "./nexus-data.js";
const previewDb = {
  ...db,
  auth: { getSession: async () => ({ data: { session: { user: { id: uid } } } }) },
  from(table) {
    if (table !== "messages") return db.from(table);
    return {
      select(_columns, options) {
        this.countOnly = options?.head === true;
        return this;
      },
      eq(column, value) {
        this.column = column;
        this.value = value;
        return this;
      },
      is() {
        return this;
      },
      neq() {
        return this;
      },
      gt() {
        return this;
      },
      order() {
        return this;
      },
      then(resolve) {
        return Promise.resolve({ count: this.column === "room_id" ? 7 : null }).then(resolve);
      },
      limit: async () => ({ data: [first] }),
    };
  },
};
const lease = { owner: uid, current: () => true };
const inbox = await inboxWithPreviews(previewDb, uid, {}, lease);
for (const p of inbox.data) if (p.kind !== "room") assert.equal(p.preview, undefined);
await assert.rejects(inboxWithPreviews(previewDb, id, {}, lease), /Konto/);
assert.equal(inbox.data.find((p) => p.kind === "room").preview, "Du: Hallo");
assert.equal(inbox.data.find((p) => p.kind === "room").unread, 7);
assert.equal(inbox.data.find((p) => p.kind === "dm").unread, undefined);
const batched = {
  ...previewDb,
  from(table) {
    const q = db.from(table);
    q.neq = () => q;
    q.limit = () => q;
    const scope =
      table === "rooms"
        ? { room_id: id, conversation_id: null }
        : { room_id: null, conversation_id: id };
    q.in = async () => ({
      data: [
        {
          id,
          latest: [{ ...scope, content: table, created_at: "2027-01-03T00:00:00Z", user_id: id }],
          unread: [
            { ...scope, user_id: id, created_at: "2027-01-01T00:00:00Z" },
            { ...scope, user_id: id, created_at: "2027-01-03T00:00:00Z" },
          ],
        },
      ],
    });
    return q;
  },
};
const batch = await inboxWithPreviews(
  batched,
  uid,
  { ["room_id." + id]: "2027-01-02T00:00:00Z" },
  lease,
);
assert.equal(batch.data.find((x) => x.kind === "room").unread, 1);
assert.equal(batch.data.find((x) => x.kind === "dm").unread, 2);
assert.equal(batch.data.find((x) => x.kind === "dm").preview, "conversations");
console.log("Nexus preview isolation, fallback and read boundaries passed");

// A stale owner epoch must never start or expose an inbox read, including A→B→A.
let epoch = 0;
const oldLease = { owner: uid, current: () => epoch === 0 };
let sessionReads = 0;
const stalePreview = {
  ...previewDb,
  auth: {
    getSession: async () => {
      sessionReads++;
      if (sessionReads === 2) epoch += 2; // other account, then back to the same UID
      return { data: { session: { user: { id: uid } } } };
    },
  },
};
await assert.rejects(inboxWithPreviews(stalePreview, uid, {}, oldLease), /Konto gewechselt/);
assert.equal(sessionReads, 2);
await assert.rejects(inboxWithPreviews(previewDb, uid, {}, oldLease), /Konto gewechselt/);
await assert.rejects(inboxWithPreviews(previewDb, uid), /Konto gewechselt/);

{
  const { inboxAlert } = await import("./nexus-inbox-alert.ts");
  const room = { kind: "room", room_id: "r" };
  const peers = [room, { kind: "dm", conversation_id: "c" }];
  const msg = {
    id: "m",
    user_id: "someone",
    room_id: "r",
    conversation_id: null,
    content: "private",
  };
  const send = (changes = {}, muted = [], eventType = "INSERT") =>
    inboxAlert({ eventType, new: { ...msg, ...changes } }, "owner", peers, muted);
  assert.equal(send(), "Es gibt eine neue Nachricht im Nexus Chat.");
  assert.equal(send({}, ["r"]), null);
  assert.equal(send({}, null), null);
  assert.equal(
    send({ room_id: null, conversation_id: "c" }, ["r"]),
    "Du hast eine neue Direktnachricht.",
  );
  assert.equal(send({ conversation_id: "c" }), null);
  assert.equal(send({ room_id: "other" }), null);
  assert.equal(send({ user_id: "owner" }), null);
  assert.equal(send({}, [], "UPDATE"), null);
  assert.equal(send({}, [], "DELETE"), null);
  console.log("Nexus foreground notice privacy, room mute and peer boundaries passed");
}
