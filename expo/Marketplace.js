import { MiraMark } from "./Art";
import { marketColors } from "./market-style";
import { games } from "./games";
import React, { useEffect, useRef, useState } from "react";
import { Modal, Alert, useWindowDimensions } from "react-native";
import {
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  LinearGradient,
  Tint,
  useTheme,
} from "./Theme";
import Search from "lucide-react-native/icons/search";
import Close from "lucide-react-native/icons/x";
import Bookmark from "lucide-react-native/icons/bookmark";
import Next from "lucide-react-native/icons/chevron-right";
import { db } from "./client";
import { friends } from "./nexus-data";
import { marketRemote } from "./market-data";
import {
  BUNDLED_MARKETPLACE_CATALOG as catalog,
  officialArtwork,
  TAGLINES,
  MARKETPLACE_INTERESTS,
  toggleMarketplaceInterest,
  getInterestRecommendations,
} from "./catalog";
import {
  MARKETPLACE_COLLECTIONS,
  getMarketplaceCollectionPlugins,
} from "./marketplace-collections";
import { searchMarketplaceApps } from "./marketplace-search";
import { GameCover, Illustration } from "./MarketArt";
import { Blocks, Action, useLocal, field, panel, title, sub } from "./MarketBlocks";
const routes = {
  "/news": "Alo News",
  "/coach": "Coach",
  "/sports": "Alo Sports",
  "/football": "Alo Sports",
  "/calisthenics": "Calisthenics",
  "/run": "Laufen",
  "/season": "Saison",
  "/battle": "Wettkampf",
  "/battle-league": "Battle-Liga",
  "/ai": "Mira",
  "/chat": "Nexus",
  "/exercises": "Übungen",
  "/profile": "Profil",
  "/training": "Training",
  "/areas": "Apps",
  "/marketplace": "Marketplace",
  "/postfach": "Postfach",
  "/health": "Health",
  "/alarm": "Wecker",
  "/programs": "Programme",
  "/leaderboard": "Rangliste",
  "/clubs": "Clubs",
};
const tools = ["today", "capture", "collections", "shortcuts", "search"];
const row = { flexDirection: "row", alignItems: "center", gap: 12 };
const heading = { ...title, fontSize: 19.2, paddingHorizontal: 4 };
const valid = (v) =>
  v &&
  ["marks", "interests", "installed", "disabled"].every(
    (k) => Array.isArray(v[k]) && v[k].every((x) => typeof x === "string"),
  );
const tagline = (p) =>
  games.find((g) => g.game === p.action?.gameId)?.description || TAGLINES[p.id] || p.description;
function colorsFor(app, light) {
  return marketColors(Object.keys(officialArtwork).indexOf(app.id), light);
}
function Picture({ app, size = 46 }) {
  const { light } = useTheme();
  return (
    <LinearGradient
      originalColors
      colors={colorsFor(app, light).icon}
      start={{ x: 0.27, y: 0 }}
      end={{ x: 0.73, y: 1 }}
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        alignItems: "center",
        justifyContent: "center",
        borderTopWidth: 1,
        borderTopColor: "#ffffff47",
      }}
    >
      {app.id === "alo-mira" ? (
        <MiraMark size={size * 0.76} />
      ) : (
        <Illustration id={officialArtwork[app.id] || "tools"} size={size * 0.76} color="#fff" />
      )}
    </LinearGradient>
  );
}
function Tile({ app, select, game, wide, narrow }) {
  const { light } = useTheme();

  return (
    <Pressable
      accessibilityLabel={"Details zu " + app.name + " ansehen"}
      onPress={() => select(app)}
      style={{
        flexBasis: wide || (!game && narrow) ? "100%" : "45%",
        flexGrow: 1,
        borderRadius: 24,
        overflow: "hidden",
        ...(game ? { aspectRatio: wide ? 1.6 : 0.8, backgroundColor: "#10131c" } : {}),
      }}
    >
      {game ? (
        <>
          <View style={{ position: "absolute", inset: 0 }}>
            <GameCover id={app.action.gameId} />
          </View>
          <LinearGradient
            colors={["transparent", "#0608109e", "#060810dc"]}
            locations={[0, 0.45, 1]}
            style={{ marginTop: "auto", padding: 14, paddingTop: 52 }}
          >
            <Text originalColors style={{ ...title, color: "white" }}>
              {app.name}
            </Text>
            <Text originalColors numberOfLines={2} style={{ color: "#ffffffdc", fontSize: 12.5 }}>
              {tagline(app)}
            </Text>
          </LinearGradient>
        </>
      ) : (
        <LinearGradient
          originalColors
          colors={colorsFor(app, light).tile}
          locations={[0, 0.85]}
          start={{ x: 0.32, y: 0 }}
          end={{ x: 0.68, y: 1 }}
          style={{ flex: 1, padding: 14, gap: 12, flexDirection: narrow ? "row" : "column" }}
        >
          <Picture app={app} />
          <View style={{ flexShrink: 1, gap: 2 }}>
            <Text style={{ ...title, fontSize: 15 }}>{app.name}</Text>
            <Text style={{ ...sub, fontSize: 12.5, lineHeight: 17 }}>{tagline(app)}</Text>
          </View>
        </LinearGradient>
      )}
    </Pressable>
  );
}
function Tool({ app, uid, visit }) {
  const id = app.action.toolId;
  const [notes, save, ready] = useLocal(
    "market.notes." + uid,
    [],
    (v) => Array.isArray(v) && v.every((n) => typeof n?.body === "string" && Number.isFinite(n.at)),
  );
  const [draft, set] = useState("");
  const query = draft.trim().toLowerCase();
  const isSearch = id === "search",
    today = id === "today";
  const links =
    id === "shortcuts"
      ? ["Mira", "Training", "Health", "Nexus", "Postfach", "Apps"]
      : today
        ? ["Dashboard", "Training"]
        : isSearch
          ? [...new Set(Object.values(routes))].filter((x) => x.toLowerCase().includes(query))
          : [];
  const shown = notes.filter(
    (n) =>
      (!today || new Date(n.at).toDateString() === new Date().toDateString()) &&
      (!isSearch || n.body.toLowerCase().includes(query)),
  );
  return (
    <View style={{ gap: 12 }}>
      <Text style={title}>{app.name}</Text>
      {(id === "capture" || isSearch) && (
        <TextInput
          style={field}
          multiline={!isSearch}
          maxLength={500}
          placeholderTextColor="#aaa"
          placeholder={isSearch ? "Apps und Notizen suchen" : "Notiz oder Link"}
          value={draft}
          onChangeText={set}
        />
      )}
      {id === "capture" && (
        <Action
          on
          disabled={!ready || !query}
          press={() => {
            if (notes.length >= 50) return Alert.alert("50 Einträge erreicht");
            save([{ body: draft.trim(), at: Date.now() }, ...notes]);
            set("");
          }}
        >
          Speichern
        </Action>
      )}
      {links.map((link) => (
        <Action key={link} press={() => visit(link)}>
          {link}
        </Action>
      ))}
      {id !== "shortcuts" && (
        <>
          <Text style={sub}>Notizen auf diesem Gerät · {shown.length}</Text>
          {shown.map((n) => (
            <View key={n.at} style={panel}>
              <Text selectable style={title}>
                {n.body}
              </Text>
              <Text style={sub}>{new Date(n.at).toLocaleString("de-DE")}</Text>
              <Action
                press={() =>
                  Alert.alert("Notiz löschen?", n.body.slice(0, 100), [
                    { text: "Abbrechen" },
                    { text: "Löschen", onPress: () => save(notes.filter((x) => x !== n)) },
                  ])
                }
              >
                Löschen
              </Action>
            </View>
          ))}
        </>
      )}
    </View>
  );
}
export function Marketplace({ uid, go, foreground }) {
  const { width } = useWindowDimensions();
  const { light } = useTheme();
  const [expanded, expand] = useState(false);
  const [focused, focus] = useState(false);
  const [group, change] = useState("official"),
    [manage, show] = useState(false),
    [query, type] = useState(""),
    [selected, select] = useState(null),
    [run, start] = useState(false),
    [remote, load] = useState([]),
    [status, message] = useState(""),
    [revision, retry] = useState(0);
  const [prefs, save, ready] = useLocal(
    "market.catalog." + uid,
    { marks: [], interests: [], installed: [], disabled: [] },
    valid,
  );
  const input = useRef();
  const shared = group === "friends";
  useEffect(() => {
    let active = true;
    load([]);
    message(shared ? "Freigaben werden geladen …" : "");
    marketRemote(db, uid, shared, friends)
      .then((rows) => {
        if (active) {
          load(rows);
          message("");
          select((prev) =>
            prev?.blocks
              ? rows.find((r) => r.id === prev.id && r.version === prev.version) || null
              : prev,
          );
        }
      })
      .catch(() => {
        if (active) {
          message(
            shared
              ? "Geteilte Apps konnten nicht geladen werden"
              : "Veröffentlichte Apps konnten nicht geladen werden.",
          );
          select((prev) => (prev?.blocks ? null : prev));
        }
      });
    return () => {
      active = false;
    };
  }, [uid, foreground, shared, revision]);
  function flip(key, id) {
    const old = prefs[key];
    save({ ...prefs, [key]: old.includes(id) ? old.filter((x) => x !== id) : [...old, id] });
  }
  function close() {
    select(null);
    start(false);
  }
  function visit(target) {
    close();
    go(target);
  }
  const built = (p) => p.action?.type === "navigate";
  const installed = (p) => built(p) || prefs.installed.includes(p.id);
  const owned = catalog.filter(
    (p) => installed(p) && p.id !== "alo-football" && p.id !== "alo-admin",
  );
  const available = catalog.filter((p) => !installed(p));
  const list = manage
    ? owned
    : group === "recommended" && prefs.interests.length
      ? getInterestRecommendations(available, prefs.interests)
      : getMarketplaceCollectionPlugins(group === "recommended" ? catalog : available, group);
  const matches = searchMarketplaceApps(
    shared ? remote : manage ? owned : [...available, ...remote],
    query,
  );
  const existing = matches && !manage && !shared ? searchMarketplaceApps(owned, query) || [] : [];
  const count = (matches?.length || 0) + existing.length;
  const marked = catalog.filter((p) => prefs.marks.includes(p.id));
  const sections = matches
    ? [[count ? count + " Treffer" : "Keine Treffer", matches, true]]
    : shared
      ? [["Von Freunden", remote, true]]
      : manage
        ? [["Installierte und enthaltene Apps", owned, true]]
        : group === "official"
          ? [
              ["Spiele", list.filter((a) => a.action.type === "open-game")],
              ["Werkzeuge", list.filter((a) => a.action.type !== "open-game")],
              ["Veröffentlichte Alo-Apps", remote, true],
            ]
          : [[group === "recommended" ? "Empfohlene Apps" : "Neu im Marketplace", list]];
  const picked = selected,
    tool = picked?.action?.toolId,
    route = routes[picked?.action?.to],
    isMarked = prefs.marks.includes(picked?.id),
    disabled = prefs.disabled.includes(picked?.id);
  const similar = picked?.action
    ? available.filter((p) => p.category === picked.category && p.id !== picked.id).slice(0, 6)
    : [];
  function line(p, wish = false) {
    const target = routes[p.action?.to],
      active =
        ready && installed(p) && tools.includes(p.action?.toolId) && !prefs.disabled.includes(p.id);
    return (
      <View style={{ ...row, padding: 6.4, gap: 8 }} key={p.id}>
        <Pressable
          accessibilityLabel={p.name + ". Details öffnen"}
          style={{ ...row, flex: 1, minHeight: 48, gap: 13.6 }}
          onPress={() => select(p)}
        >
          <Picture app={p} />
          <View style={{ flex: 1 }}>
            <Text style={{ ...title, fontSize: 15 }}>{p.name}</Text>
            {p.shared && <Text style={sub}>Von {p.publisher} geteilt</Text>}
            <Text style={{ ...sub, fontSize: 12.5 }}>
              {prefs.disabled.includes(p.id) ? "Noch nicht aktiviert · " : ""}
              {tagline(p)}
            </Text>
          </View>
          {!wish && !target && !active && <Tint icon={Next} color="#aaa" size={18} />}
        </Pressable>
        {wish ? (
          <Pressable
            accessibilityLabel={"Von Merkliste entfernen: " + p.name}
            style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}
            onPress={() => flip("marks", p.id)}
          >
            <Tint icon={Bookmark} size={18} color="#badcff" />
          </Pressable>
        ) : target || active ? (
          <Pressable
            accessibilityLabel={"Öffnen: " + p.name}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: 12,
              borderRadius: 22,
              backgroundColor: "#90baff29",
            }}
            onPress={() => {
              if (target) visit(target);
              else {
                select(p);
                start(true);
              }
            }}
          >
            <Text style={{ color: "#badcff", fontWeight: "600" }}>Öffnen</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ gap: 18 }}>
      <View style={{ ...row, paddingHorizontal: 4 }}>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              ...heading,
              paddingHorizontal: 0,
              fontSize: Math.max(24, Math.min(30.4, width * 0.06)),
              fontWeight: "700",
            }}
          >
            Marketplace
          </Text>
          <Text style={{ ...sub, fontSize: 13.6 }}>Apps und Spiele entdecken</Text>
        </View>
        {!shared && (
          <Pressable
            onPress={() => {
              show(!manage);
              type("");
            }}
            style={{
              width: width < 480 ? 108 : undefined,
              minHeight: 44,
              backgroundColor: manage ? "#badcff" : "#181818",
              padding: 8,
              borderRadius: 13,
              justifyContent: "center",
            }}
          >
            <Text
              style={{
                textAlign: "center",
                fontSize: 13,
                fontWeight: "600",
                color: manage ? "#101820" : "white",
              }}
            >
              {manage ? "Apps entdecken" : "Installierte verwalten"}
            </Text>
          </Pressable>
        )}
      </View>
      <View
        style={{
          ...row,
          backgroundColor: "#181818",
          paddingHorizontal: 16,
          borderRadius: 26,
          borderWidth: 2,
          borderColor: focused ? "#80b7ef" : "transparent",
        }}
      >
        <Tint icon={Search} color="#bbb" size={20} />
        <TextInput
          ref={input}
          onFocus={() => focus(true)}
          onBlur={() => focus(false)}
          autoComplete="off"
          accessibilityLabel="Apps und Spiele suchen"
          value={query}
          onChangeText={type}
          maxLength={160}
          placeholder="Apps und Spiele suchen"
          placeholderTextColor="#aaa"
          style={{ ...title, fontWeight: "400", minHeight: 48, flex: 1 }}
        />
        {!!query && (
          <Pressable
            hitSlop={12}
            accessibilityLabel="Suche zurücksetzen"
            onPress={() => {
              type("");
              input.current?.focus();
            }}
          >
            <Tint icon={Close} color="#bbb" size={20} />
          </Pressable>
        )}
      </View>
      <View style={{ ...row, gap: 2, backgroundColor: "#181818", padding: 3, borderRadius: 15.2 }}>
        {MARKETPLACE_COLLECTIONS.map((c) => (
          <Pressable
            key={c.id}
            accessibilityState={{ selected: group === c.id && !manage }}
            onPress={() => {
              type("");
              show(false);
              change(c.id);
              if ((c.id === "friends") !== shared) load([]);
            }}
            style={{
              minHeight: 44,
              flex: 1,
              borderRadius: 10,
              justifyContent: "center",
              backgroundColor: group === c.id && !manage ? "#badcff" : "transparent",
            }}
          >
            <Text
              style={{
                fontWeight: "600",
                textAlign: "center",
                fontSize: width < 360 ? 11.5 : 12.8,
                color: group === c.id && !manage ? "#101820" : light ? "#555" : "#b5b5b5",
              }}
            >
              {c.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {!ready && (
        <Text style={sub}>Installationsstatus wird geladen oder ist derzeit nicht verfügbar.</Text>
      )}
      {group === "recommended" && !manage && (
        <View style={{ ...row, flexWrap: "wrap", gap: 6 }}>
          {MARKETPLACE_INTERESTS.map((t) => (
            <Action
              key={t.id}
              disabled={!ready}
              on={prefs.interests.includes(t.id)}
              press={() =>
                save({ ...prefs, interests: toggleMarketplaceInterest(prefs.interests, t.id) })
              }
            >
              {t.label}
            </Action>
          ))}
        </View>
      )}
      {!matches && !shared && !manage && !!marked.length && (
        <View>
          <Pressable
            accessibilityState={{ expanded }}
            style={{ minHeight: 44, justifyContent: "center" }}
            onPress={() => expand(!expanded)}
          >
            <Text style={heading}>
              Merkliste · {marked.length} gemerkt {expanded ? "⌃" : "⌄"}
            </Text>
          </Pressable>
          {expanded && (
            <>
              {marked.map((p) => line(p, true))}
              <Text style={sub}>Nur für dein Konto auf diesem Gerät.</Text>
            </>
          )}
        </View>
      )}
      {!!status && <Text style={sub}>{status}</Text>}
      {shared && !status && !remote.length && (
        <View style={panel}>
          <Text style={title}>Noch keine Apps von Freunden</Text>
          <Text style={sub}>
            Hier erscheinen Apps, sobald Freunde etwas für den Alo-Marketplace freigeben.
          </Text>
        </View>
      )}
      {sections.map(([label, entries, rows]) =>
        !entries.length && !matches ? null : (
          <View key={label} style={{ gap: 12 }}>
            <Text style={heading}>{label}</Text>
            {rows ? (
              <View style={{ gap: 5.6 }}>
                {matches && !!entries.length && !shared && (
                  <Text style={sub}>
                    {manage ? "Installierte und enthaltene Apps" : "Noch nicht installierte Apps"}
                  </Text>
                )}
                {entries.map((p) => line(p))}
                {!!existing.length && <Text style={sub}>Schon in Alo</Text>}
                {existing.map((p) => line(p))}
                {matches && !count && (
                  <Text style={sub}>
                    Keine Alo-App passt zu „{query}“. Versuche einen anderen Begriff.
                  </Text>
                )}
              </View>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                {entries.map((p, i) => (
                  <Tile
                    key={p.id}
                    app={p}
                    select={select}
                    game={p.action.type === "open-game"}
                    wide={label === "Spiele" && i === 0 && entries.length % 2 === 1}
                    narrow={width < 340}
                  />
                ))}
              </View>
            )}
          </View>
        ),
      )}
      <Action press={() => retry((n) => n + 1)}>Aktualisieren</Action>
      {picked && (
        <Modal
          transparent
          animationType="fade"
          onRequestClose={() => (run ? start(false) : close())}
        >
          <View
            style={{
              flex: 1,
              backgroundColor: "#0009",
              justifyContent: "center",
              alignItems: "center",
              padding: 16,
            }}
          >
            <Pressable
              style={{ position: "absolute", inset: 0 }}
              accessibilityLabel="Schließen"
              onPress={close}
            />
            <View
              style={{
                width: "100%",
                maxWidth: 512,
                maxHeight: "85%",
                borderRadius: 26,
                padding: 18,
                backgroundColor: "#111",
              }}
            >
              <View style={{ ...row, marginBottom: 15 }}>
                <Picture app={picked} />
                <View style={{ flex: 1 }}>
                  <Text style={{ ...title, fontSize: 18 }}>{picked.name}</Text>
                  <Text style={sub}>
                    {picked.shared ? "Von " + picked.publisher + " geteilt" : picked.publisher}
                  </Text>
                </View>
                <Pressable hitSlop={14} onPress={close} accessibilityLabel="Schließen">
                  <Tint icon={Close} color="white" size={22} />
                </Pressable>
              </View>
              <ScrollView
                key={picked.id}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ gap: 14 }}
              >
                {run ? (
                  <Tool app={picked} uid={uid} visit={visit} />
                ) : (
                  <>
                    <Text style={sub}>{picked.description}</Text>
                    {picked.blocks ? (
                      <Blocks app={picked} uid={uid} />
                    ) : (
                      <>
                        <Text style={sub}>
                          Katalogfassung {picked.version} ·{" "}
                          {built(picked) ? "Alo-Bereich" : "Alo-Erweiterung"}
                        </Text>
                        {route ? (
                          <Action on press={() => visit(route)}>
                            Öffnen
                          </Action>
                        ) : tools.includes(tool) ? (
                          <>
                            {!installed(picked) ? (
                              <Action
                                on
                                disabled={!ready}
                                press={() => flip("installed", picked.id)}
                              >
                                Installieren
                              </Action>
                            ) : (
                              <>
                                <Action on disabled={disabled} press={() => start(true)}>
                                  Öffnen
                                </Action>
                                <Action press={() => flip("disabled", picked.id)}>
                                  {disabled ? "Aktivieren" : "Deaktivieren"}
                                </Action>
                                <Action
                                  press={() =>
                                    Alert.alert(
                                      "Verknüpfung entfernen?",
                                      "Deine gespeicherten Notizen bleiben erhalten.",
                                      [
                                        { text: "Abbrechen" },
                                        {
                                          text: "Entfernen",
                                          onPress: () => {
                                            save({
                                              ...prefs,
                                              installed: prefs.installed.filter(
                                                (x) => x !== picked.id,
                                              ),
                                              disabled: prefs.disabled.filter(
                                                (x) => x !== picked.id,
                                              ),
                                            });
                                            close();
                                          },
                                        },
                                      ],
                                    )
                                  }
                                >
                                  Entfernen
                                </Action>
                              </>
                            )}
                            <Text style={sub}>
                              Lokale Verknüpfung · Zugriff auf die Marketplace-Notizen dieses Kontos
                              auf dem Gerät.
                            </Text>
                          </>
                        ) : (
                          <Text style={sub}>In dieser Android-Version noch nicht verfügbar.</Text>
                        )}
                        <Pressable
                          disabled={!ready}
                          onPress={() => flip("marks", picked.id)}
                          style={{ ...row, minHeight: 46 }}
                        >
                          <Tint icon={Bookmark} color="#badcff" size={20} />
                          <Text style={{ ...title, color: "#badcff" }}>
                            {isMarked ? "Von Merkliste entfernen" : "Merken"}
                          </Text>
                        </Pressable>
                        {!!similar.length && (
                          <>
                            <Text style={heading}>Ähnliche Apps</Text>
                            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
                              {similar.map((p, i) => (
                                <Tile
                                  key={p.id}
                                  app={p}
                                  select={select}
                                  game={p.action.type === "open-game"}
                                  wide={
                                    i === 0 &&
                                    similar.length % 2 === 1 &&
                                    similar.every((a) => a.action.type === "open-game")
                                  }
                                  narrow={width < 360}
                                />
                              ))}
                            </View>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}
