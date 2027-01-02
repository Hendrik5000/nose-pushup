import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable, useTheme } from "./Theme";
import * as vault from "expo-secure-store";
import { randomUUID } from "expo-crypto";
import { db } from "./client";
import { ToolButton } from "./NativeToolPanels";
import { nativeToolColors } from "./app-icon-colors";
import { NativeBossArt } from "./NativeBossArt";
import { NATIVE_BOSSES, createNativeBossStore, readNativeBoss } from "./native-boss";

const storeDefault = createNativeBossStore(vault);
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const fmt = (v) => v.toLocaleString("de-DE");
export function NativeBoss({
  uid,
  current,
  tone,
  store = storeDefault,
  client = db,
  now = () => new Date(),
  id = randomUUID,
}) {
  const { light } = useTheme();
  const [loaded, setLoaded] = useState(null),
    [state, setState] = useState(null),
    [summary, setSummary] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [confirm, setConfirm] = useState(false);
  const scope = useRef(null),
    latest = useRef(current),
    lock = useRef(null);
  latest.current = current;
  if (
    !scope.current ||
    scope.current.uid !== uid ||
    scope.current.store !== store ||
    scope.current.client !== client
  )
    scope.current = { uid, store, client, active: false };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && latest.current();
  useEffect(() => {
    issued.active = true;
    lock.current = null;
    setLoaded(issued);
    setState(null);
    setSummary(null);
    setBusy(false);
    setMessage("");
    setConfirm(false);
    store.read(uid, allowed).then(
      (s) => {
        if (allowed()) setState(s);
      },
      () => {
        if (allowed()) setMessage("Kampfstand konnte nicht gelesen werden.");
      },
    );
    return () => {
      issued.active = false;
    };
  }, [issued]);
  if (!allowed() || loaded !== issued) return null;
  async function change(job, onSuccess) {
    if (!allowed() || lock.current) return;
    const token = {};
    lock.current = token;
    setBusy(true);
    setMessage("");
    try {
      const s = await job();
      if (allowed() && lock.current === token) {
        setState(s);
        onSuccess?.();
      }
    } catch (error) {
      if (allowed() && lock.current === token)
        setMessage(error?.message || "Kampfstand konnte nicht gespeichert werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  function start(boss) {
    if (!state || state.active) return;
    void change(
      () => store.start(uid, allowed, state.version, boss, now(), id()),
      () => {
        setSummary(null);
        setConfirm(false);
      },
    );
  }
  async function refresh() {
    if (!state?.active || !allowed() || lock.current) return;
    const token = {};
    lock.current = token;
    setBusy(true);
    setMessage("");
    setSummary(null);
    setConfirm(false);
    try {
      const proof = await readNativeBoss(client, uid, allowed, state.active, now());
      if (!allowed() || lock.current !== token) return;
      if (proof.status !== "ready") {
        setMessage(
          proof.status === "guest"
            ? "Melde dich mit einem regulären Konto an, um gespeicherte Trainings zu lesen."
            : proof.status === "expired"
              ? "Dieser Kampf ist älter als 366 Tage. Ein vollständiger Verlauf kann hier nicht geprüft werden."
              : "Gespeicherte Treffer konnten nicht vollständig geladen werden.",
        );
        return;
      }
      setSummary(proof.summary);
      if (proof.summary.beaten) {
        const won = await store.win(uid, allowed, state.version, proof, id());
        if (allowed() && lock.current === token) {
          setState(won);
          setSummary(null);
          setMessage("Boss besiegt! Dein lokaler Fortschritt wurde gespeichert.");
        }
      }
    } catch (error) {
      if (allowed() && lock.current === token)
        setMessage(error?.message || "Treffer konnten nicht bestätigt werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  const active = NATIVE_BOSSES.find((b) => b.id === state?.active?.boss);
  return (
    <View style={{ gap: 14 }}>
      <Text style={note}>
        Nur gespeicherte Trainingseinheiten zählen als Treffer. Kein Antippen für Punkte, keine XP
        oder Wettbewerbswertung. Trainiere in deinem eigenen Tempo.
      </Text>
      {!state ? (
        <ToolButton
          tone={tone}
          label="Kampfstand neu laden"
          disabled={busy || !message}
          onPress={() => void change(() => store.read(uid, allowed))}
        />
      ) : active ? (
        <View style={{ gap: 12 }}>
          <View
            style={{
              alignItems: "center",
              gap: 6,
              padding: 16,
              borderRadius: 22,
              backgroundColor: nativeToolColors(active.turn, light).soft,
            }}
          >
            <NativeBossArt id={active.id} tone={nativeToolColors(active.turn, light)} size={140} />
            <Text style={{ fontWeight: "700", fontSize: 20 }}>{active.name}</Text>
            <Text style={note}>{active.line}</Text>
            <Text style={{ fontWeight: "700", fontSize: 25 }}>
              {summary
                ? fmt(summary.left) + " / " + fmt(summary.hp) + " Leben"
                : fmt(active.hp) + " Leben"}
            </Text>
            {summary ? (
              <View
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: summary.hp, now: summary.left }}
                style={{
                  width: "100%",
                  height: 12,
                  borderRadius: 6,
                  backgroundColor: tone.tile,
                  overflow: "hidden",
                }}
              >
                <View
                  originalColors
                  style={{
                    width: (summary.left / summary.hp) * 100 + "%",
                    height: 12,
                    borderRadius: 6,
                    backgroundColor: tone.ink,
                  }}
                />
              </View>
            ) : (
              <Text style={note}>Treffer noch nicht geprüft.</Text>
            )}
          </View>
          <ToolButton
            main
            tone={tone}
            label={busy ? "Treffer werden geprüft …" : "Treffer aus Training laden"}
            disabled={busy}
            onPress={refresh}
          />
          {summary && (
            <View style={{ gap: 7 }}>
              <Text style={{ fontWeight: "700" }}>
                {fmt(summary.own)} bestätigte Treffer aus gespeicherten Trainings
              </Text>
              {!!summary.ignored && (
                <Text style={note}>
                  {summary.ignored} Einträge ohne bekannte Einheit wurden nicht gezählt.
                </Text>
              )}
              {summary.recent.map((hit) => (
                <View
                  key={hit.id}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                  }}
                >
                  <Text style={{ flex: 1 }}>{hit.name}</Text>
                  <Text>{fmt(hit.damage)} Treffer</Text>
                </View>
              ))}
            </View>
          )}
          {confirm ? (
            <View style={{ gap: 8 }}>
              <Text style={note}>
                Nur diesen lokalen Kampf beenden? Gespeicherte Trainings und frühere Siege bleiben
                erhalten.
              </Text>
              <ToolButton
                tone={tone}
                label="Beenden bestätigen"
                disabled={busy}
                onPress={() =>
                  void change(
                    () => store.abandon(uid, allowed, state.version, id()),
                    () => {
                      setSummary(null);
                      setConfirm(false);
                    },
                  )
                }
              />
              <ToolButton
                tone={tone}
                label="Weiterkämpfen"
                disabled={busy}
                onPress={() => {
                  if (allowed() && !lock.current) setConfirm(false);
                }}
              />
            </View>
          ) : (
            <ToolButton
              tone={tone}
              label="Kampf beenden"
              disabled={busy}
              onPress={() => {
                if (allowed() && !lock.current) setConfirm(true);
              }}
            />
          )}
        </View>
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {NATIVE_BOSSES.map((boss, index) => {
            const locked = index > state.victories.length;
            const colors = nativeToolColors(boss.turn, light);
            return (
              <Pressable
                key={boss.id}
                accessibilityRole="button"
                accessibilityLabel={
                  boss.name + ", " + (locked ? "gesperrt" : fmt(boss.hp) + " Leben")
                }
                accessibilityState={{ disabled: locked || busy }}
                disabled={locked || busy}
                onPress={() => start(boss.id)}
                originalColors
                style={{
                  flexBasis: "47%",
                  flexGrow: 1,
                  minHeight: 140,
                  borderRadius: 22,
                  padding: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  backgroundColor: colors.soft,
                  opacity: locked ? 0.55 : 1,
                }}
              >
                <NativeBossArt id={boss.id} tone={colors} />
                <Text style={{ fontWeight: "700", textAlign: "center" }}>{boss.name}</Text>
                <Text style={note}>
                  {locked ? "Gesperrt" : fmt(boss.hp) + " Leben"}
                  {state.victories.includes(boss.id) ? " · Besiegt" : ""}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={note}>
          {message}
        </Text>
      )}
      <Text style={note}>
        Privater Solo-Kampf auf diesem Gerät. Nur bekannte Übungseinheiten werden gezählt.
        Freundescodes, Web-Synchronisierung und gemeinsame Kämpfe folgen separat.
      </Text>
    </View>
  );
}
