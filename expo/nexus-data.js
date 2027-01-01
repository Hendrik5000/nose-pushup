import { isChatImagePath } from "./nexus-images.ts";
import { currentOwner } from "./native-account-privacy.js";

export function target(peer) {
  const room = peer.kind === "room";
  const id = room ? peer.room_id : peer.conversation_id;
  if (
    !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id) ||
    Boolean(peer.room_id) === Boolean(peer.conversation_id)
  )
    throw Error("Ungültiger Chat");
  return {
    id,
    column: room ? "room_id" : "conversation_id",
    other: room ? "conversation_id" : "room_id",
    room,
  };
}
export function writable(peer) {
  return (
    peer.kind === "room" ||
    (peer.kind === "group" && ["owner", "moderator", "member"].includes(peer.role)) ||
    (peer.kind === "dm" && peer.is_friend === true)
  );
}
export function matches(peer, m) {
  const t = target(peer);
  return m[t.column] === t.id && m[t.other] === null;
}
export function validImage(peer, m) {
  const t = target(peer);
  return (
    matches(peer, m) &&
    isChatImagePath(m.attachment_url) &&
    m.attachment_url.startsWith(m.user_id + "/" + (t.room ? "room" : "conv") + "-" + t.id + "/")
  );
}
export async function conversations(db) {
  const results = await Promise.all([
    db.rpc("get_my_dms"),
    db.rpc("my_groups"),
    db.from("rooms").select("id,name,description").order("created_at"),
  ]);
  const [direct, groups, rooms] = results.map((r) => (r.error ? [] : r.data || []));
  const data = [
    ...direct.map((x) => ({ ...x, kind: "dm" })),
    ...groups
      .filter((x) => ["owner", "moderator", "member"].includes(x.role))
      .map((x) => ({ ...x, kind: "group", other_name: x.name || "Gruppe" })),
    ...rooms.map((x) => ({
      kind: "room",
      room_id: x.id,
      other_name: x.name,
      description: x.description,
    })),
  ].filter((x) => {
    try {
      return !!target(x);
    } catch {
      return false;
    }
  });
  const failures = results.flatMap((r, i) =>
    r.error ? [["Direktchats", "Gruppen", "Räume"][i]] : [],
  );
  return {
    data,
    error: failures.length ? failures.join(", ") + " konnten nicht geladen werden." : null,
  };
}
export async function transcript(db, peer) {
  const t = target(peer);
  const result = await db
    .from("messages")
    .select(
      "id,room_id,conversation_id,user_id,content,created_at,edited_at,reply_to_id,attachment_url,attachment_type,attachment_name",
    )
    .eq(t.column, t.id)
    .is(t.other, null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(200);
  if (result.error || !result.data?.length) return result;
  const rows = result.data.filter((m) => matches(peer, m));
  const senders = [...new Set(rows.map((m) => m.user_id))].slice(0, 100);
  const [names, reacts] = await Promise.all([
    db.rpc("get_chat_display_names", { p_user_ids: senders }),
    db
      .from("message_reactions")
      .select("id,message_id,user_id,emoji")
      .in(
        "message_id",
        rows.map((m) => m.id),
      ),
  ]);
  const people = new Map((names.data || []).map((x) => [x.user_id, x.display_name]));
  const ids = new Map(rows.map((m) => [m.id, m]));
  return {
    data: rows.map((m) => ({
      ...m,
      name: people.get(m.user_id) || (peer.kind === "dm" ? peer.other_name : "Mitglied"),
      quote: ids.get(m.reply_to_id)?.content,
      reactions: (reacts.data || []).filter((r) => r.message_id === m.id),
    })),
  };
}
export async function deliver(db, peer, row) {
  if (!writable(peer) || !matches(peer, row)) throw Error();
  const { error } = await db.from("messages").insert(row);
  if (!error) return;
  const { data } = await db
    .from("messages")
    .select("user_id,content,room_id,conversation_id,reply_to_id")
    .eq("id", row.id)
    .eq("user_id", row.user_id)
    .maybeSingle();
  if (
    !data ||
    !matches(peer, data) ||
    data.content !== row.content ||
    data.reply_to_id !== row.reply_to_id
  )
    throw error;
}

export async function friends(db, uid) {
  const { data, error } = await db
    .from("friendships")
    .select("requester_id,addressee_id,status")
    .or("requester_id.eq." + uid + ",addressee_id.eq." + uid)
    .eq("status", "accepted");
  if (error) throw error;
  const ids = [
    ...new Set(
      data
        .filter(
          (x) => x.status === "accepted" && (x.requester_id === uid || x.addressee_id === uid),
        )
        .map((x) => (x.requester_id === uid ? x.addressee_id : x.requester_id)),
    ),
  ].filter((id) => id !== uid);
  const list = [];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    const profiles = await db
      .from("public_profiles")
      .select("id,display_name,avatar_url")
      .in("id", part);
    if (profiles.error) throw profiles.error;
    list.push(...profiles.data.filter((p) => part.includes(p.id)));
  }
  return list.sort((a, b) => (a.display_name || "").localeCompare(b.display_name || "", "de"));
}
export async function startConversation(db, uid, contacts, selected, title) {
  const isGroup = title !== null;
  const members = [...new Set(selected)];
  if (
    !members.length ||
    members.length > 30 ||
    (!isGroup && members.length !== 1) ||
    members.some((id) => id === uid || !contacts.some((c) => c.id === id)) ||
    (isGroup && !title.trim())
  )
    throw Error();
  const auth = await db.auth.getSession();
  if (auth.data.session?.user.id !== uid) throw Error();
  const { data, error } = isGroup
    ? await db.rpc("create_group", { p_name: title.trim(), p_members: members })
    : await db.rpc("get_or_create_dm", { p_other: members[0] });
  if (error) throw error;
  const other = contacts.find((c) => c.id === members[0]);
  const peer = isGroup
    ? {
        kind: "group",
        role: "owner",
        conversation_id: data,
        other_name: title.trim(),
        members: members.length + 1,
      }
    : {
        kind: "dm",
        is_friend: true,
        conversation_id: data,
        other_name: other.display_name || "Freund",
        other_id: other.id,
      };
  target(peer);
  return peer;
}

// Fetch only the most recent visible message in each authorized conversation.
// Partial failures keep the conversation itself accessible.
export async function inboxWithPreviews(db, uid, marks = {}, account) {
  const current = async () => {
    if (!currentOwner(account, uid)) throw Error("Konto gewechselt");
    const { data, error } = await db.auth.getSession();
    if (error || data?.session?.user?.id !== uid || !currentOwner(account, uid))
      throw Error("Konto gewechselt");
  };
  await current();
  const result = await conversations(db);
  await current();
  function readSince(peer) {
    const t = target(peer);
    const stamp = Date.parse(marks[t.column + "." + t.id]);
    return Number.isFinite(stamp) ? new Date(stamp).toISOString() : null;
  }
  const queue = [];
  function describe(peer, m) {
    peer.last_message_at = m.created_at;
    peer.preview =
      (m.user_id === uid ? "Du: " : "") +
      (m.content?.trim() || (m.attachment_url ? "Anhang" : "Nachricht zurückgezogen"));
  }
  async function embedded(room) {
    const table = room ? "rooms" : "conversations",
      key = "messages!messages_" + (room ? "room" : "conversation") + "_id_fkey",
      other = room ? "conversation_id" : "room_id";
    const rows = result.data.filter((x) => target(x).room === room);
    for (let offset = 0; offset < rows.length; offset += 50) {
      const batch = rows.slice(offset, offset + 50);
      await current();
      try {
        const { data, error } = await db
          .from(table)
          .select(
            "id,latest:" +
              key +
              "(id,room_id,conversation_id,content,created_at,user_id,attachment_url),unread:" +
              key +
              "(id,room_id,conversation_id,created_at,user_id)",
          )
          .is("latest." + other, null)
          .order("created_at", { referencedTable: "latest", ascending: false })
          .order("id", { referencedTable: "latest", ascending: false })
          .limit(1, { referencedTable: "latest" })
          .is("unread." + other, null)
          .neq("unread.user_id", uid)
          .order("created_at", { referencedTable: "unread", ascending: false })
          .order("id", { referencedTable: "unread", ascending: false })
          .limit(100, { referencedTable: "unread" })
          .in(
            "id",
            batch.map((p) => target(p).id),
          );
        if (error || !Array.isArray(data)) throw Error();
        const byId = new Map(data.map((r) => [r.id, r]));
        for (const p of batch) {
          const t = target(p),
            r = byId.get(t.id);
          if (
            !Array.isArray(r?.latest) ||
            r.latest.some((m) => !matches(p, m) || !Number.isFinite(Date.parse(m.created_at))) ||
            !Array.isArray(r.unread) ||
            r.unread.some(
              (m) =>
                !matches(p, m) || m.user_id === uid || !Number.isFinite(Date.parse(m.created_at)),
            )
          ) {
            queue.push(p);
            continue;
          }
          if (r.latest[0]) describe(p, r.latest[0]);
          const since = readSince(p);
          p.unread = r.unread.filter(
            (m) => !since || Date.parse(m.created_at) > Date.parse(since),
          ).length;
        }
      } catch {
        queue.push(...batch);
      }
    }
  }
  await Promise.all([embedded(true), embedded(false)]);
  await current();
  async function next() {
    while (queue.length) {
      const peer = queue.shift(),
        t = target(peer);
      await current();
      try {
        const { data, error } = await db
          .from("messages")
          .select("room_id,conversation_id,content,user_id,created_at,attachment_url")
          .eq(t.column, t.id)
          .is(t.other, null)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(1);
        if (
          error ||
          !Array.isArray(data) ||
          data.some((m) => !matches(peer, m) || !Number.isFinite(Date.parse(m.created_at)))
        ) {
          peer.previewFailed = true;
        } else if (data[0]) {
          describe(peer, data[0]);
        }
      } catch {
        peer.previewFailed = true;
      }
      await current();
      try {
        let query = db
          .from("messages")
          .select("id", { count: "exact", head: true })
          .eq(t.column, t.id)
          .is(t.other, null)
          .neq("user_id", uid);
        const since = readSince(peer);
        if (since) query = query.gt("created_at", since);
        const { count, error } = await query;
        if (!error && Number.isSafeInteger(count) && count >= 0) peer.unread = count;
      } catch {
        // Missing counts stay unknown; never fabricate zero or an unread badge.
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, next));
  await current();
  return result;
}
