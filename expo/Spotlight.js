import { NativePrivateSearch } from "./NativeSavedSearch";
import React, { useEffect, useRef, useState } from "react";
import { Keyboard, NativeModules, useWindowDimensions } from "react-native";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import Layers from "lucide-react-native/icons/layers";
import Lock from "lucide-react-native/icons/lock";
import Calculator from "lucide-react-native/icons/calculator";
import Copy from "lucide-react-native/icons/copy";
import Right from "lucide-react-native/icons/chevron-right";
import Ruler from "lucide-react-native/icons/ruler";
import Search from "lucide-react-native/icons/search";
import X from "lucide-react-native/icons/x";
import { Pressable, ScrollView, Text, TextInput, Tint, View, useTheme } from "./Theme";
import { ALO_LIBRARY_QUERY_LIMIT } from "./library-data";
import { spotlightAnswer } from "./spotlight-answer";
import { spotlightMiraQuery } from "./spotlight-mira-draft";
import { SPOTLIGHT_AREAS, spotlightAreaHits, spotlightRouteActions } from "./spotlight-results";

const ink = { color: "#fafafa" };
const muted = { color: "#b9b9b9" };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };

function IconAction({ label, Icon, onPress, plain = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 22,
        backgroundColor: pressed ? "#303030" : plain ? "transparent" : "#242424",
      })}
    >
      <Tint icon={Icon} color="#fafafa" size={20} />
    </Pressable>
  );
}

// The original web parser produces every answer; no API, persistence or private queries.
export function SpotlightInstantAnswer({ answer, lease }) {
  const [copyStatus, setCopyStatus] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const Picture = answer.kind === "calculation" ? Calculator : Ruler;
  async function copy() {
    if (!mounted.current || !lease?.current()) return;
    try {
      if (!NativeModules.AloTextPicker?.copyResult) throw new Error("Clipboard unavailable");
      await NativeModules.AloTextPicker.copyResult(answer.text);
      if (mounted.current && lease.current()) setCopyStatus("Ergebnis kopiert.");
    } catch {
      if (mounted.current && lease.current())
        setCopyStatus("Kopieren nicht möglich. Das Ergebnis kann markiert werden.");
    }
  }
  if (!lease?.current()) return null;
  return (
    <View
      accessibilityLabel="Sofortergebnis"
      style={{
        padding: 12,
        borderWidth: 1,
        borderColor: "#303030",
        borderRadius: 18,
        backgroundColor: "#242424",
        gap: 8,
      }}
    >
      <View style={{ ...row, flexWrap: "wrap" }}>
        <Tint icon={Picture} size={16} color="#fafafa" />
        <Text style={{ ...ink, fontSize: 14, fontWeight: "600", flexShrink: 1 }}>
          {answer.kind === "calculation" ? "Rechner" : "Einheiten"}
        </Text>
        <Text style={{ ...muted, fontSize: 12, marginLeft: "auto", flexShrink: 1 }}>
          Auf diesem Gerät
        </Text>
      </View>
      <Text style={{ ...muted, fontSize: 14 }}>{answer.input}</Text>
      <View style={{ ...row, flexWrap: "wrap", justifyContent: "space-between" }}>
        <Text
          accessibilityLiveRegion="polite"
          selectable
          style={{
            ...ink,
            fontSize: 24,
            fontWeight: "700",
            fontVariant: ["tabular-nums"],
            minWidth: 0,
            flexShrink: 1,
          }}
        >
          {answer.approximate ? "≈ " : "= "}
          {answer.text}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ergebnis kopieren"
          onPress={copy}
          style={({ pressed }) => ({
            ...row,
            minHeight: 44,
            paddingHorizontal: 10,
            borderRadius: 12,
            backgroundColor: pressed ? "#383838" : "#303030",
          })}
        >
          <Tint icon={Copy} color="#fafafa" size={16} />
          <Text style={{ ...ink, fontSize: 14 }}>Kopieren</Text>
        </Pressable>
      </View>
      {!!copyStatus && (
        <Text accessibilityLiveRegion="polite" style={{ ...muted, fontSize: 13 }}>
          {copyStatus}
        </Text>
      )}
    </View>
  );
}

// Match Web's layout only with applications that actually exist on Android.
// Native Now offers the matching device-clock draft and explicit Android handoff.
const QUICK_APPS = [
  ["Mira", "Mira"],
  ["Nexus", "Nexus Chat"],
  ["Health", "Gesundheit"],
  ["Wecker", "Wecker"],
  ["Rangliste", "Rangliste"],
  ["Postfach", "Postfach"],
];

export function spotlightQuickEntries(results) {
  return QUICK_APPS.flatMap(([id, label]) => {
    const app = results.find((entry) => entry.id === id);
    return app ? [{ ...app, label }] : [];
  });
}

function DirectActionRow({ label, detail, route, onPress, renderPicture, contained = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={detail}
      onPress={onPress}
      style={({ pressed }) => ({
        ...row,
        gap: 12,
        minHeight: 52,
        paddingVertical: 6,
        paddingHorizontal: 8,
        borderRadius: 16,
        backgroundColor: pressed ? "#242424" : contained ? "#181818" : "transparent",
        ...(contained ? { borderWidth: 1, borderColor: "#303030" } : {}),
      })}
    >
      {renderPicture(route, 36)}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ ...ink, fontSize: 15, fontWeight: "700" }}>{label}</Text>
        <Text style={{ ...muted, fontSize: 12 }}>{detail}</Text>
      </View>
      <Tint icon={Right} color="#b9b9b9" size={16} />
    </Pressable>
  );
}

function MiraDraftAction({ text, lease, onAskMira, renderPicture }) {
  const [problem, setProblem] = useState("");
  if (!lease.current()) return null;
  const label = `Mira fragen: „${text}“`;
  function press() {
    if (!lease.current()) return;
    let status;
    try {
      status = onAskMira(text);
    } catch {
      status = "invalid";
    }
    if (!lease.current() || status === "ready") return;
    setProblem(
      status === "busy"
        ? "Mira ist gerade beschäftigt. Beende die laufende Antwort oder Spracheingabe und versuche es erneut."
        : status === "too-long"
          ? "Dein Mira-Entwurf ist zu voll. Kürze ihn zuerst."
          : "Der Suchtext konnte nicht übernommen werden.",
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <DirectActionRow
        route="Mira"
        contained
        label={label}
        detail="Zum aktuellen Mira-Entwurf hinzufügen. Du sendest selbst."
        onPress={press}
        renderPicture={renderPicture}
      />
      {!!problem && (
        <Text accessibilityLiveRegion="polite" style={{ ...muted, fontSize: 13 }}>
          {problem}
        </Text>
      )}
    </View>
  );
}

export function SpotlightPanel({
  query,
  onQuery,
  onClose,
  onOpen,
  onAskMira,
  results,
  availableRoutes = [],
  renderPicture,
  lease,
}) {
  const { light } = useTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const [focused, setFocused] = useState(true);
  const [resultRevision, reviseResults] = useState(0);
  const [area, setArea] = useState("all");
  const field = useRef(null);
  const queryScope = useRef({ query, area });
  if (queryScope.current.query !== query || queryScope.current.area !== area)
    queryScope.current = { query, area };
  const issuedQuery = queryScope.current;
  if (!lease?.current()) return null;
  // Invalidate pending result callbacks immediately on an edit or filter change.
  const resultLease = {
    ...lease,
    current: () => lease.current() && queryScope.current === issuedQuery,
  };
  const change = (value) => {
    if (!lease.current()) return;
    if (value !== queryScope.current.query) {
      const nextArea = value.trim() ? queryScope.current.area : "all";
      queryScope.current = { query: value, area: nextArea };
      if (!value.trim()) setArea("all");
      reviseResults((previous) => previous + 1);
    }
    onQuery(value);
  };
  const changeArea = (next) => {
    if (!resultLease.current() || next === queryScope.current.area) return;
    queryScope.current = { query, area: next };
    setArea(next);
    reviseResults((previous) => previous + 1);
  };
  const submit = () => {
    // All current Android results are computed while typing. The arrow shows
    // those results by dismissing the keyboard, never by starting a network search.
    if (!lease.current() || !query.trim()) return;
    field.current?.blur();
    Keyboard.dismiss();
  };
  const resultKey = `${resultRevision}:${query}:${area}`;
  const answer = spotlightAnswer(query);
  const typed = !!query.trim();
  const miraText = typeof onAskMira === "function" ? spotlightMiraQuery(query) : null;
  const actualResults = availableRoutes.length
    ? results.filter((app) => availableRoutes.includes(app.id))
    : results;
  const hits = typed ? spotlightAreaHits(actualResults, area).slice(0, 6) : [];
  const actions = typed ? spotlightRouteActions(query, availableRoutes) : [];
  const quick = typed ? [] : spotlightQuickEntries(actualResults);
  const columns = fontScale > 1.25 || width < 300 ? 2 : 3;
  const gap = 8;
  const accent = light ? "#07689c" : "#9ce4ff";
  const cardWidth = Math.max(0, (width - 32 - gap * (columns - 1)) / columns);
  return (
    <View
      style={{
        flex: 1,
        alignSelf: "stretch",
        backgroundColor: "#000",
        paddingHorizontal: 16,
        paddingTop: 16,
      }}
    >
      <View style={{ ...row, gap: 12 }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            backgroundColor: "#181818",
          }}
        >
          <Layers size={20} color={accent} />
        </View>
        <Text
          accessibilityRole="header"
          style={{ ...ink, flex: 1, minWidth: 0, fontSize: 22, fontWeight: "700" }}
        >
          Überall suchen
        </Text>
        <IconAction label="Spotlight schließen" Icon={X} onPress={onClose} plain />
      </View>
      <View
        testID="alo-spotlight-search"
        style={{
          ...row,
          gap: 4,
          marginTop: 14,
          minHeight: 58,
          paddingLeft: 14,
          paddingRight: 4,
          borderRadius: 30,
          borderWidth: 2,
          borderColor: focused ? accent : "#474747",
          backgroundColor: "#181818",
        }}
      >
        <Tint icon={Search} color="#b9b9b9" size={20} />
        <TextInput
          ref={field}
          accessibilityLabel="Überall suchen"
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          placeholder="Was suchst du?"
          placeholderTextColor="#b9b9b9"
          maxLength={Math.max(ALO_LIBRARY_QUERY_LIMIT, 120)}
          value={query}
          onChangeText={change}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={submit}
          style={{ ...ink, flex: 1, minWidth: 0, minHeight: 48, fontSize: 16 }}
        />
        {!!query && (
          <IconAction
            label="Suche zurücksetzen"
            Icon={X}
            plain
            onPress={() => {
              if (!lease.current()) return;
              change("");
              field.current?.focus();
            }}
          />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Suchergebnisse anzeigen"
          accessibilityHint="Zeigt die lokalen Ergebnisse und schließt die Tastatur."
          accessibilityState={{ disabled: !typed }}
          disabled={!typed}
          onPress={submit}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 22,
            backgroundColor: typed ? accent : "#242424",
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <ArrowRight size={20} color={typed ? (light ? "#fff" : "#111214") : "#949494"} />
        </Pressable>
      </View>
      {typed && (
        <ScrollView
          horizontal
          accessibilityLabel="App-Treffer nach Bereich filtern"
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
          style={{
            flexGrow: 0,
            marginTop: 16,
            borderRadius: 28,
            backgroundColor: "#242424",
          }}
          contentContainerStyle={{
            flexGrow: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 3,
            padding: 3,
          }}
        >
          {SPOTLIGHT_AREAS.map(([id, label]) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: area === id }}
              onPress={() => changeArea(id)}
              style={({ pressed }) => ({
                flexGrow: 1,
                flexShrink: 0,
                minWidth: 44,
                minHeight: 44,
                paddingHorizontal: 8,
                borderRadius: 24,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor:
                  area === id || pressed ? (light ? "#d7d7d7" : "#383838") : "transparent",
              })}
            >
              <Text
                style={{
                  color: area === id ? accent : "#fafafa",
                  fontSize: 14,
                  fontWeight: "700",
                }}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {/* Replace only the results subtree; the input keeps its focus and native identity. */}
      <ScrollView
        key={resultKey}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: typed ? 18 : 24,
          paddingBottom: 24,
          gap: 20,
        }}
      >
        {!!answer && <SpotlightInstantAnswer key={resultKey} answer={answer} lease={resultLease} />}
        {!typed && !!quick.length && (
          <View style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={{ ...ink, fontSize: 18, fontWeight: "700" }}>
              Schnell öffnen
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
              {quick.map((app) => (
                <Pressable
                  key={app.id}
                  accessibilityRole="button"
                  accessibilityLabel={app.label + " öffnen"}
                  onPress={() => {
                    if (resultLease.current()) onOpen(app.id);
                  }}
                  style={({ pressed }) => ({
                    width: cardWidth,
                    minHeight: 104,
                    paddingVertical: 12,
                    paddingHorizontal: 4,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: "#303030",
                    backgroundColor: pressed ? "#242424" : "#181818",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                  })}
                >
                  {renderPicture(app.id, 46)}
                  <Text style={{ ...ink, fontSize: 13, fontWeight: "700", textAlign: "center" }}>
                    {app.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {!typed && (
          <View style={{ gap: 12 }}>
            <Text accessibilityRole="header" style={{ ...ink, fontSize: 18, fontWeight: "700" }}>
              Gleich hier erledigen
            </Text>
            <View style={{ ...row, flexWrap: "wrap" }}>
              {["2+2", "90 min in h", "Wecker 6:45", "Training", "Mira"].map((example) => (
                <Pressable
                  key={example}
                  accessibilityRole="button"
                  accessibilityLabel={"Nach " + example + " suchen"}
                  onPress={() => change(example)}
                  style={({ pressed }) => ({
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 14,
                    borderRadius: 24,
                    borderWidth: 1,
                    borderColor: "#303030",
                    backgroundColor: pressed ? "#303030" : "#181818",
                  })}
                >
                  <Text style={{ ...ink, fontSize: 14 }}>{example}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {(!!actions.length || miraText) && (
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={{ ...ink, fontSize: 18, fontWeight: "700" }}>
              Direkt erledigen
            </Text>
            {actions.map((action) => (
              <DirectActionRow
                key={action.id}
                route={action.route}
                label={action.label}
                detail={action.detail}
                renderPicture={renderPicture}
                onPress={() => {
                  if (resultLease.current()) onOpen(action.route, action.tool ?? action.alarmTime);
                }}
              />
            ))}
            {miraText && (
              <MiraDraftAction
                key={miraText}
                text={miraText}
                lease={resultLease}
                onAskMira={onAskMira}
                renderPicture={renderPicture}
              />
            )}
          </View>
        )}
        {!!hits.length && (
          <View style={{ gap: 8 }}>
            <Text accessibilityRole="header" style={{ ...ink, fontSize: 18, fontWeight: "700" }}>
              In Alo
            </Text>
            {hits.map((app) => (
              <Pressable
                key={app.id}
                accessibilityRole="button"
                accessibilityLabel={app.label + " öffnen"}
                onPress={() => {
                  if (resultLease.current()) onOpen(app.id);
                }}
                style={({ pressed }) => ({
                  ...row,
                  minHeight: 58,
                  padding: 10,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: "#303030",
                  backgroundColor: pressed ? "#242424" : "#181818",
                })}
              >
                {renderPicture(app.id, 40)}
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <Text style={{ ...ink, fontSize: 15, fontWeight: "700" }}>{app.label}</Text>
                  <Text numberOfLines={1} style={{ ...muted, fontSize: 12 }}>
                    {app.section}
                  </Text>
                </View>
                <Tint icon={Right} color="#b9b9b9" size={18} />
              </Pressable>
            ))}
          </View>
        )}
        {typed && !answer && area === "all" && (
          <NativePrivateSearch
            query={query}
            lease={resultLease}
            openTool={(id) => {
              if (resultLease.current()) onOpen("Werkzeuge", id);
            }}
          />
        )}
        {typed && !hits.length && area !== "all" && (
          <Text style={{ ...muted, textAlign: "center" }}>
            Keine App-Treffer in diesem Bereich.
          </Text>
        )}
        {typed && !answer && !hits.length && area === "all" && (
          <Text style={{ ...muted, textAlign: "center" }}>Keine passenden Apps im Katalog.</Text>
        )}
        <View style={{ ...row, alignItems: "flex-start" }}>
          <Tint icon={Lock} color="#b9b9b9" size={16} />
          <Text style={{ ...muted, flex: 1, fontSize: 12 }}>
            Apps, Rechnen und Einheiten · auf diesem Gerät
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
