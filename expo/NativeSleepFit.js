import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { db } from "./client";
import { readNativeSleepFit } from "./native-sleep-fit";

const heading = { color: "#fafafa", fontSize: 16, lineHeight: 24 };
const note = { color: "#bbb", fontSize: 13, lineHeight: 19.5, fontWeight: "400" };
const card = {
  flex: 1,
  minWidth: 0,
  borderRadius: 16,
  backgroundColor: "#242424",
  alignItems: "center",
  justifyContent: "center",
  paddingVertical: 10,
  paddingHorizontal: 4,
  gap: 3,
};
const value = { color: "#fafafa", fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] };
const empty = { status: "idle", summary: null };

export function SleepFitResult({ summary, tone }) {
  if (!summary.ready)
    return (
      <View style={{ gap: 12 }}>
        <Text style={heading}>
          Noch zu wenige Tage. Ein Vergleich braucht je {summary.least} Trainingstage nach langen
          und nach kurzen Nächten.
        </Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {[
            ["ab 7 Std.", summary.long],
            ["unter 7 Std.", summary.short],
          ].map(([label, count]) => (
            <View key={label} style={card}>
              <Text style={value}>
                {Math.min(count, summary.least)}/{summary.least}
              </Text>
              <Text style={{ ...note, fontSize: 12, textAlign: "center" }}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  const most = Math.max(summary.long.reps, summary.short.reps);
  const gap = summary.short.reps
    ? Math.round((summary.long.reps / summary.short.reps - 1) * 100)
    : 0;
  return (
    <View style={{ gap: 12 }}>
      <Text style={heading}>
        {Math.abs(gap) < 5
          ? "Bei dir macht die Länge der Nacht bisher kaum einen Unterschied."
          : "Nach mindestens 7 Stunden Schlaf schaffst du im Schnitt " +
            Math.abs(gap) +
            " % " +
            (gap > 0 ? "mehr" : "weniger") +
            " Wiederholungen."}
      </Text>
      {[
        ["Ab 7 Stunden Schlaf", summary.long],
        ["Unter 7 Stunden", summary.short],
      ].map(([name, side]) => (
        <View key={name} style={{ gap: 6 }}>
          <Text style={{ ...heading, fontSize: 16, fontWeight: "700" }}>
            {name} <Text style={note}>{side.days} Trainingstage</Text>
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1, minWidth: 4 }}>
              <View
                originalColors
                style={{
                  width: (most > 0 ? (side.reps / most) * 100 : 0) + "%",
                  minWidth: 4,
                  height: 22,
                  backgroundColor: tone.ink,
                  borderTopRightRadius: 4,
                  borderBottomRightRadius: 4,
                }}
              />
            </View>
            <Text style={{ ...value, fontSize: 16, flexShrink: 0, width: "40%" }}>
              {side.reps} <Text style={note}>Wdh. am Tag</Text>
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export function NativeSleepFit({ uid, current, tone, database = db }) {
  const [state, setState] = useState(empty);
  const token = useRef(null),
    lease = useRef({ uid, current });
  lease.current = { uid, current };
  const expected = token.current;
  const valid = () =>
    expected !== null &&
    token.current === expected &&
    lease.current.uid === uid &&
    expected.database === database &&
    current() &&
    lease.current.current();
  useEffect(() => {
    const session = { uid, database, busy: false };
    token.current = session;
    setState({ ...empty });
    return () => {
      if (token.current === session) token.current = null;
    };
  }, [uid, database]);
  async function read() {
    if (!valid() || expected.busy) return;
    const issued = current;
    const guard = () => valid() && issued();
    expected.busy = true;
    setState({ status: "loading", summary: null });
    try {
      const loaded = await readNativeSleepFit(database, uid, guard);
      if (guard()) setState(loaded);
    } finally {
      expected.busy = false;
    }
  }
  if (!valid() || expected.uid !== uid) return null;
  return (
    <View style={{ gap: 12 }}>
      {state.status === "ready" && <SleepFitResult summary={state.summary} tone={tone} />}
      {state.status !== "ready" && (
        <Text style={heading} accessibilityLiveRegion="polite">
          {state.status === "loading"
            ? "Schlaf und Training werden verglichen …"
            : state.status === "guest"
              ? "Für den Vergleich ist ein eigenes Alo-Konto erforderlich."
              : state.status === "failed" || state.status === "stale"
                ? "Deine Werte konnten nicht vollständig geladen werden."
                : "Vergleiche deine eingetragenen Schlaf- und Trainingsdaten."}
        </Text>
      )}
      {state.status === "ready" ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Neu laden"
          onPress={read}
          style={{
            minHeight: 44,
            alignSelf: "flex-end",
            justifyContent: "center",
            paddingHorizontal: 10,
          }}
        >
          <Text style={{ ...note, fontWeight: "600" }}>Neu laden</Text>
        </Pressable>
      ) : (
        <ToolButton
          label={state.status === "failed" ? "Erneut versuchen" : "Meine Werte vergleichen"}
          main
          tone={tone}
          disabled={state.status === "loading"}
          onPress={read}
        />
      )}
      <Text style={note}>
        Letzte 90 Tage. Nur Schlaf und Training aus deinem eigenen Alo-Konto; lokale
        Web-Schlafprotokolle fehlen noch. Der Vergleich zeigt, was zusammen vorkommt, nicht was die
        Ursache ist.
      </Text>
    </View>
  );
}
