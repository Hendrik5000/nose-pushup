import { Text, TextInput, View, Pressable, Tint } from "./Theme";
import React, { useEffect, useState, useRef } from "react";
import { AppState, Alert, Image } from "react-native";
import { db } from "./client";
import { friends, startConversation } from "./nexus-data";
import {
  createFriendsClient,
  createPostfachClient,
  describePostfachItem,
  describeResolution,
  isUnread,
  isActionable,
  isExpired,
  filterAloNotifications,
  ALO_NOTIFICATION_FILTERS,
  groupPostfachByDate,
  formatPostfachWhen,
  searchPostfachItems,
  countOtherPostfachMatches,
  formatFriendCodeInput,
  formatFriendCode,
  isValidFriendCode,
} from "./inbox-data";
import All from "lucide-react-native/icons/inbox";
import Bell from "lucide-react-native/icons/bell-dot";
import Invite from "lucide-react-native/icons/user-round-plus";
import Phone from "lucide-react-native/icons/phone";
import Sparkles from "lucide-react-native/icons/sparkles";
import Search from "lucide-react-native/icons/search";
import Refresh from "lucide-react-native/icons/refresh-cw";
import X from "lucide-react-native/icons/x";
const icons = { all: All, unread: Bell, invites: Invite, calls: Phone, updates: Sparkles };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const text = { color: "#f8f8f8", fontSize: 15, lineHeight: 21 };
const muted = { color: "#bababa", fontSize: 13, lineHeight: 19 };
const heading = { ...text, fontWeight: "700", fontSize: 19, letterSpacing: -0.4, lineHeight: 24 };
const fill = { backgroundColor: "#ffffff10", borderRadius: 18, padding: 12 };
const button = { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" };
const blue = "#badcff";
function Action({ name, press, busy, Icon }) {
  return (
    <Pressable
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={name}
      onPress={press}
      style={({ pressed }) => ({ ...button, opacity: busy || pressed ? 0.5 : 1 })}
    >
      {Icon ? (
        <Tint icon={Icon} color={blue} size={19} />
      ) : (
        <Text style={{ ...text, color: blue, fontWeight: "600", fontSize: 13 }}>{name}</Text>
      )}
    </Pressable>
  );
}
function Item({ item, now, run, busy, mail, contacts, chat }) {
  const { title, body } = describePostfachItem(item);
  const pending = isActionable(item),
    unread = isUnread(item);
  const status = pending
    ? "Antwort ausstehend"
    : !item.resolvedAt && isExpired(item)
      ? "Abgelaufen"
      : describeResolution(item);
  const Icon =
    item.kind === "missed_call" ? Phone : item.kind === "feature_release" ? Sparkles : Invite;
  function respond(accept) {
    run(async () => {
      const result = await contacts.respond(item.refId, accept);
      return result === "accepted"
        ? "Einladung angenommen"
        : result === "declined"
          ? "Einladung abgelehnt"
          : "Diese Einladung ist nicht mehr offen.";
    });
  }
  return (
    <View
      style={
        pending
          ? { ...fill, backgroundColor: "#182634", borderRadius: 22 }
          : { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#ffffff19" }
      }
    >
      <View style={{ ...row, alignItems: "flex-start", gap: 12 }}>
        <View
          style={{ ...button, width: 46, height: 46, borderRadius: 23, backgroundColor: "#314765" }}
        >
          <Text style={{ ...heading, color: blue }}>{Array.from(item.fromName)[0]}</Text>
          {item.fromAvatarUrl?.startsWith("https://") &&
            item.fromAvatarUrl.startsWith(db.supabaseUrl + "/storage/v1/object/public/") && (
              <Image
                style={{ position: "absolute", width: 46, height: 46, borderRadius: 23 }}
                source={{ uri: item.fromAvatarUrl }}
              />
            )}
          <View
            style={{
              position: "absolute",
              bottom: -3,
              right: -3,
              backgroundColor: "#10131a",
              borderRadius: 12,
              padding: 3,
            }}
          >
            <Tint icon={Icon} color={blue} size={15} />
          </View>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ ...text, fontWeight: "700" }}>
            {title}
            {unread && (
              <Text accessibilityLabel="Neu" style={{ color: blue }}>
                {" "}
                ●
              </Text>
            )}
          </Text>
          <Text selectable style={text}>
            {body}
          </Text>
          <Text style={muted}>
            {[formatPostfachWhen(item.createdAt, now)?.display || "Zeitpunkt unbekannt", status]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <View style={{ ...row, flexWrap: "wrap", columnGap: 16 }}>
            {pending && item.kind === "friend_request" && item.refId && (
              <>
                <Action name="Annehmen" busy={busy} press={() => respond(true)} />
                <Action name="Ablehnen" busy={busy} press={() => respond(false)} />
              </>
            )}
            {item.kind === "friend_accepted" && item.fromUserId && (
              <Action name="Chat öffnen" busy={busy} press={() => chat(item.fromUserId)} />
            )}
            {unread && (
              <Action
                name="Als gelesen markieren"
                busy={busy}
                press={() => run(() => mail.markRead([item.id]))}
              />
            )}
            {!pending && (
              <Action
                name="Löschen"
                busy={busy}
                press={() =>
                  Alert.alert("Meldung löschen?", title, [
                    { text: "Abbrechen" },
                    {
                      text: "Löschen",
                      style: "destructive",
                      onPress: () => run(() => mail.remove([item.id])),
                    },
                  ])
                }
              />
            )}
          </View>
        </View>
      </View>
    </View>
  );
}
export function Inbox({ uid, open }) {
  const [items, set] = useState([]),
    [status, info] = useState("Wird geladen …"),
    [filter, pick] = useState("all"),
    [query, search] = useState(""),
    [busy, setBusy] = useState(false),
    [code, show] = useState(""),
    [draft, type] = useState(""),
    [now, time] = useState(new Date()),
    [sent, update] = useState(null);
  const mounted = useRef(false),
    sequence = useRef(0),
    lock = useRef(false);
  const contacts = createFriendsClient(db);
  const mail = createPostfachClient({
    list: (n) =>
      db
        .from("postfach_items")
        .select("*")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(n),
    markRead: (ids, read_at) =>
      db.from("postfach_items").update({ read_at }).eq("user_id", uid).in("id", ids),
    remove: (ids) => db.from("postfach_items").delete().eq("user_id", uid).in("id", ids),
  });
  async function check() {
    const { data, error } = await db.auth.getSession();
    if (error || data.session?.user.id !== uid || !mounted.current) throw Error();
  }
  async function refresh() {
    const seq = ++sequence.current;
    try {
      await check();
      const next = await mail.list();
      if (mounted.current && seq === sequence.current) {
        set(next);
        info("");
        time(new Date());
      }
    } catch {
      if (mounted.current && seq === sequence.current)
        info("Postfach konnte nicht aktualisiert werden.");
    }
  }
  useEffect(() => {
    mounted.current = true;
    refresh();
    let timer;
    const channel = db
      .channel("postfach-" + uid)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "postfach_items", filter: "user_id=eq." + uid },
        () => {
          clearTimeout(timer);
          timer = setTimeout(refresh, 350);
        },
      )
      .subscribe();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    const interval = setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, 60000);
    return () => {
      mounted.current = false;
      sequence.current++;
      clearTimeout(timer);
      clearInterval(interval);
      sub.remove();
      db.removeChannel(channel);
    };
  }, [uid]);
  async function run(action) {
    if (lock.current || !mounted.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await check();
      const msg = await action();
      if (mounted.current && typeof msg === "string") Alert.alert(msg);
      if (mounted.current) await refresh();
    } catch {
      if (mounted.current)
        Alert.alert("Aktion konnte nicht bestätigt werden. Bitte aktualisiere das Postfach.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const filtered = filterAloNotifications(items, filter);
  const visible = searchPostfachItems(filtered, query);
  const more = countOtherPostfachMatches(items, filtered, query);
  const pending = visible.filter((x) => isActionable(x));
  const groups = groupPostfachByDate(
    visible.filter((x) => !isActionable(x)),
    now,
  );
  const unread = visible.filter((x) => isUnread(x)).map((x) => x.id);
  function chat(id) {
    run(async () => {
      const people = await friends(db, uid);
      await check();
      const peer = await startConversation(db, uid, people, [id], null);
      if (mounted.current) open(peer);
    });
  }
  function entry(item) {
    return <Item key={item.id} {...{ item, now, run, busy, mail, contacts, chat }} />;
  }
  return (
    <View style={{ gap: 14 }}>
      <View style={row}>
        <Text style={{ ...muted, flex: 1 }}>Einladungen, Anrufe und Updates</Text>
        <Action Icon={Refresh} name="Aktualisieren" press={refresh} />
      </View>
      <View style={{ ...row, ...fill, paddingVertical: 0 }}>
        <Tint icon={Search} color="#bbb" size={18} />
        <TextInput
          style={{ ...text, flex: 1, minHeight: 46 }}
          placeholder="Suchen"
          placeholderTextColor="#bbb"
          maxLength={150}
          value={query}
          onChangeText={search}
        />
        {!!query && <Action Icon={X} name="Suche löschen" press={() => search("")} />}
      </View>
      <View style={{ ...row, flexWrap: "wrap", gap: 6 }}>
        {ALO_NOTIFICATION_FILTERS.filter((f) => icons[f.id]).map(({ id, label }) => {
          const Icon = icons[id],
            selected = id === filter,
            color = selected ? "#101820" : "#fafafa";
          const n =
            id === "all" ? 0 : filterAloNotifications(items, id).filter((x) => isUnread(x)).length;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => pick(id)}
              style={{
                ...button,
                width: "31.8%",
                minHeight: 60,
                borderRadius: 12,
                backgroundColor: selected ? blue : "#ffffff10",
                gap: 5,
              }}
            >
              <Tint icon={Icon} size={18} color={color} />
              <Text style={{ color, fontSize: 11, fontWeight: "500" }}>{label}</Text>
              {n > 0 && (
                <Text
                  style={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    color,
                    fontSize: 12,
                    fontWeight: "700",
                  }}
                >
                  {n}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
      {!!status && <Text style={muted}>{status}</Text>}
      {more > 0 && <Action name={more + " weitere Treffer in Alle"} press={() => pick("all")} />}
      {unread.length > 0 && (
        <Action
          name="Angezeigte als gelesen markieren"
          busy={busy}
          press={() => run(() => mail.markRead(unread))}
        />
      )}
      {pending.length > 0 && (
        <>
          <Text style={heading}>Offen · {pending.length}</Text>
          {pending.map(entry)}
        </>
      )}
      <Text style={heading}>Verlauf</Text>
      {!visible.length && !status && (
        <Text style={muted}>{query ? "Keine Treffer" : "Keine Meldungen"}</Text>
      )}
      {groups.map((g) => (
        <View key={g.key}>
          <Text style={muted}>{g.label}</Text>
          {g.entries.map(entry)}
        </View>
      ))}
      <View style={{ ...fill, gap: 8 }}>
        <Text style={heading}>Freunde hinzufügen</Text>
        <Action
          name="Dein Freundescode"
          busy={busy}
          press={() =>
            run(async () => {
              show(formatFriendCode(await contacts.getMyCode()));
            })
          }
        />
        {!!code && (
          <Text selectable style={{ ...heading, textAlign: "center", letterSpacing: 2 }}>
            {code}
          </Text>
        )}
        <Text style={text}>Code eingeben</Text>
        <TextInput
          autoCapitalize="characters"
          autoCorrect={false}
          style={{ ...text, ...fill }}
          placeholder="XXXX-XXXX"
          placeholderTextColor="#aaa"
          value={draft}
          onChangeText={(v) => type(formatFriendCodeInput(v))}
        />
        <Action
          name="Einladung senden"
          busy={busy || !isValidFriendCode(draft)}
          press={() =>
            run(async () => {
              const result = await contacts.sendRequestByCode(draft);
              if (result.ok) {
                type("");
                update(null);
              }
              return result.message;
            })
          }
        />
        <Action
          name="Gesendete Einladungen"
          busy={busy}
          press={() => run(async () => update(await contacts.listSent()))}
        />
        {sent?.length === 0 && <Text style={muted}>Keine offenen Einladungen</Text>}
        {sent?.map((s) => (
          <View style={row} key={s.friendshipId}>
            <Text style={{ ...text, flex: 1 }}>{s.toName}</Text>
            <Action
              name="Zurückziehen"
              busy={busy}
              press={() =>
                run(async () => {
                  await contacts.withdraw(s.friendshipId);
                  update(await contacts.listSent());
                })
              }
            />
          </View>
        ))}
      </View>
    </View>
  );
}
