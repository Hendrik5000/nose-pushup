import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable } from "./Theme";
import { nativeDailyStore } from "./native-daily-store";
import { inboxShelf, promptShelf, travelShelf } from "./NativePromptShelf";
import { whiteboardStore } from "./NativeWhiteboard";
import { readSavedSearch, savedSearchQueryValid } from "./native-saved-search";

const sources = {
  prompts: (owner, current) => promptShelf.read(owner, current),
  inbox: (owner, current) => inboxShelf.read(owner, current),
  travel: (owner, current) => travelShelf.read(owner, current),
  board: (owner, current) => whiteboardStore.read(owner, current),
  ...Object.fromEntries(
    ["shopping", "countdown", "cards", "study", "grades"].map((kind) => [
      kind,
      (owner, current) => nativeDailyStore.read(owner, kind, current),
    ]),
  ),
};
const sub = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const idle = { status: "idle", hits: [], total: 0, unavailable: 0 };
function Button({ label, disabled, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={!!disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        borderRadius: 18,
        backgroundColor: "#242424",
        minHeight: 48,
        paddingHorizontal: 14,
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled || pressed ? 0.55 : 1,
      })}
    >
      <Text style={{ fontWeight: "600", color: "#fafafa", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}
export function NativePrivateSearch({ query, lease, openTool, inputs = sources }) {
  const [state, setState] = useState(idle);
  const scope = useRef(null),
    latest = useRef(lease);
  latest.current = lease;
  if (
    !scope.current ||
    scope.current.owner !== lease?.owner ||
    scope.current.epoch !== lease?.epoch ||
    scope.current.query !== query ||
    scope.current.inputs !== inputs
  ) {
    scope.current = {
      owner: lease?.owner,
      epoch: lease?.epoch,
      query,
      inputs,
      mounted: false,
      busy: false,
    };
  }
  const issued = scope.current;
  const current = () =>
    scope.current === issued &&
    issued.mounted &&
    lease?.current() === true &&
    latest.current?.current() === true;
  useEffect(() => {
    issued.mounted = true;
    setState({ ...idle });
    return () => {
      issued.mounted = false;
    };
  }, [issued]);
  async function read() {
    if (!current() || issued.busy || !savedSearchQueryValid(query)) return;
    issued.busy = true;
    setState({ ...idle, status: "loading", scope: issued });
    try {
      const result = await readSavedSearch(inputs, issued.owner, current, query);
      if (current()) setState({ ...result, scope: issued });
    } finally {
      issued.busy = false;
    }
  }
  if (!lease?.current() || !savedSearchQueryValid(query)) return null;
  const shown = state.scope === issued ? state : idle;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: "700" }}>
        Private Geräteeinträge
      </Text>
      <Text style={sub}>
        Einträge dieses Alo-Kontos auf diesem Gerät durchsuchen. Nur nach deinem Klick, ohne KI-
        oder Netzaufruf.
      </Text>
      <Button
        label={
          shown.status === "loading"
            ? "Geräteeinträge werden gesucht …"
            : shown.status === "idle"
              ? "In Geräteeinträgen suchen"
              : "Geräteeinträge erneut suchen"
        }
        disabled={shown.status === "loading"}
        onPress={read}
      />
      {shown.status === "ready" || shown.status === "partial" ? (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {shown.total} Treffer
          {shown.total > 12 ? " · erste 12" : ""}
          {shown.status === "partial" ? " · " + shown.unavailable + " Quellen nicht lesbar" : ""}
        </Text>
      ) : shown.status === "failed" ? (
        <Text style={sub} accessibilityLiveRegion="polite">
          Geräteeinträge konnten nicht gelesen werden.
        </Text>
      ) : null}
      {shown.hits.map((hit) => (
        <Pressable
          key={hit.key}
          accessibilityRole="button"
          accessibilityLabel={hit.title + " · " + hit.source + " öffnen"}
          accessibilityHint="Öffnet das zugehörige Werkzeug, nicht einen externen Link."
          onPress={() => {
            if (current()) openTool?.(hit.tool);
          }}
          disabled={!openTool}
          style={({ pressed }) => ({
            minHeight: 55,
            padding: 10,
            borderRadius: 16,
            backgroundColor: pressed ? "#303030" : "#181818",
            borderWidth: 1,
            borderColor: "#303030",
            gap: 3,
          })}
        >
          <Text numberOfLines={2} style={{ fontWeight: "600" }}>
            {hit.title}
          </Text>
          <Text style={sub}>
            {hit.source} · Treffer in {hit.match}
          </Text>
        </Pressable>
      ))}
      <Text style={sub}>
        Tagebücher, versiegelte Zeitkapseln, Gesundheitsdaten, Chats und Cloud-Inhalte werden hier
        nicht durchsucht.
      </Text>
    </View>
  );
}
export function NativeSavedSearchTool({ uid, current, openTool }) {
  const [query, change] = useState("");
  return (
    <View style={{ gap: 12 }}>
      <Text style={sub}>Suche in deinen privaten Alo-Werkzeugen auf diesem Gerät.</Text>
      <TextInput
        value={query}
        onChangeText={change}
        maxLength={120}
        accessibilityLabel="Geräteeinträge durchsuchen"
        placeholder="Was suchst du?"
        style={{
          minHeight: 48,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: "#ffffff24",
          paddingHorizontal: 12,
          color: "#fafafa",
        }}
      />
      <NativePrivateSearch
        query={query}
        lease={{ owner: uid, epoch: 0, current }}
        openTool={openTool}
      />
    </View>
  );
}
