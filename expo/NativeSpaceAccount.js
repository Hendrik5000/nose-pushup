import React, { useEffect, useRef, useState } from "react";
import { View, Text, Pressable } from "./Theme";
import { db } from "./client";
import { createNativeSpaceAccount, sameSpaceSchedule } from "./native-space-account";
import { SPACE_IDS, spaceScheduleFromState } from "./space-schedule";

const labels = {
  school: "Schule",
  gym: "Training",
  gaming: "Gaming",
  night: "Nacht",
  own: "Alltag",
};
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };
const clock = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const statusText = {
  ready: "Kontostand gelesen.",
  unavailable: "Kontostand nicht verfügbar. Dein Gerät bleibt unverändert.",
  guest: "Nur mit einem regulären Alo-Konto verfügbar.",
  conflict: "Der Kontostand wurde inzwischen geändert. Bitte erneut laden.",
  unconfirmed: "Speicherung im Konto nicht bestätigt. Bitte erneut laden.",
  invalid: "Auswahl geändert oder nicht lesbar. Bitte erneut laden.",
  saved: "Im Alo-Konto gespeichert und erneut gelesen.",
  unchanged: "Kontostand entspricht bereits dieser Auswahl.",
  applied: "Kontostand auf diesem Gerät gespeichert und erneut gelesen.",
  "apply-failed": "Gerätespeicherung nicht bestätigt. Bitte erneut prüfen.",
  stale: "Konto oder Ansicht gewechselt.",
};
function Snapshot({ title, value }) {
  return (
    <View style={{ gap: 6, backgroundColor: "#191919", padding: 12, borderRadius: 16 }}>
      <Text style={{ color: "#fafafa", fontWeight: "700" }}>{title}</Text>
      {!value ? (
        <Text style={note}>Keine gespeicherte Auswahl.</Text>
      ) : (
        <>
          <Text style={note}>
            {value.auto ? "Automatischer Wechsel" : "Manuell: " + labels[value.chosen ?? "own"]}
          </Text>
          {SPACE_IDS.map((id) => (
            <Text key={id} style={{ color: "#fafafa", fontSize: 13 }}>
              {labels[id]} · {clock(value[id])}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}
export function NativeSpaceAccount({ control, uid, client = db }) {
  const [preview, setPreview] = useState(null),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [readyScope, setReadyScope] = useState(null);
  const latest = useRef(control),
    scope = useRef(null),
    lock = useRef(null);
  latest.current = control;
  if (
    !scope.current ||
    scope.current.uid !== uid ||
    scope.current.client !== client ||
    scope.current.epoch !== control.spaceAccountEpoch
  )
    scope.current = { uid, client, epoch: control.spaceAccountEpoch, active: false, gateway: null };
  const issued = scope.current;
  const allowed = () =>
    issued === scope.current &&
    issued.active &&
    Number.isSafeInteger(issued.epoch) &&
    issued.epoch >= 0 &&
    latest.current.spaceAccountEpoch === issued.epoch &&
    latest.current.ready &&
    latest.current.current();
  useEffect(() => {
    issued.active = true;
    issued.gateway = createNativeSpaceAccount(client, { owner: uid, current: allowed });
    lock.current = null;
    setPreview(null);
    setBusy(false);
    setNotice("");
    setReadyScope(issued);
    return () => {
      issued.active = false;
    };
  }, [issued]);
  const shown = spaceScheduleFromState(control.schedule);
  function freshDevice() {
    const now = latest.current.getSpaceSchedule?.();
    return sameSpaceSchedule(now, shown) ? now : null;
  }
  async function act(kind) {
    if (!allowed() || lock.current) return;
    const token = {};
    lock.current = token;
    setBusy(true);
    setNotice("");
    const current = () => allowed() && lock.current === token;
    try {
      if (kind === "read") {
        setPreview(null);
        const result = await issued.gateway.read();
        if (!current()) return;
        if (result.status === "ready") setPreview(result);
        setNotice(statusText[result.status] ?? statusText.unavailable);
      } else if (preview?.status === "ready") {
        const local = freshDevice();
        if (!local) {
          setNotice(statusText.invalid);
          return;
        }
        if (kind === "save") {
          const result = await issued.gateway.save(local, preview.row?.revision ?? 0);
          if (!current()) return;
          if (result.status === "saved" || result.status === "unchanged")
            setPreview({ status: "ready", row: result.row });
          else setPreview(null);
          setNotice(statusText[result.status] ?? statusText.unavailable);
        } else if (kind === "apply" && preview.row) {
          const value = preview.row.value;
          const again = await issued.gateway.read();
          if (!current()) return;
          if (
            again.status !== "ready" ||
            again.row?.revision !== preview.row.revision ||
            !sameSpaceSchedule(again.row.value, value)
          ) {
            setPreview(again.status === "ready" ? again : null);
            setNotice(statusText.conflict);
            return;
          }
          if (!sameSpaceSchedule(local, latest.current.getSpaceSchedule?.())) {
            setNotice(statusText.invalid);
            return;
          }
          const done = await latest.current.applySpaceSchedule?.(value, local, current);
          if (current()) setNotice(statusText[done === true ? "applied" : "apply-failed"]);
        }
      }
    } catch {
      if (current()) setNotice(statusText.unavailable);
    } finally {
      if (current()) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  if (readyScope !== issued || !allowed() || !shown) return null;
  const button = (label, kind, disabled) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => void act(kind)}
      style={{
        minHeight: 46,
        borderRadius: 16,
        backgroundColor: "#242424",
        padding: 12,
        justifyContent: "center",
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ color: "#fafafa", fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: "#fafafa", fontWeight: "700", fontSize: 16 }}>Alo-Kontoabgleich</Text>
      <Text style={note}>
        Gleiche Zeiten und den aktiven Space mit der Website ab. Erst deine bewusste Auswahl ändert
        den jeweiligen Stand. Dashboard-Widgets werden nicht übertragen.
      </Text>
      <Snapshot title="Dieses Gerät" value={shown} />
      {button("Kontostand laden", "read", busy)}
      {preview?.status === "ready" && (
        <>
          <Snapshot title="Alo-Konto" value={preview.row?.value} />
          {button(
            "Kontostand auf Gerät übernehmen",
            "apply",
            busy || !preview.row || sameSpaceSchedule(preview.row.value, shown),
          )}
          {button(
            "Gerätestand im Konto speichern",
            "save",
            busy || sameSpaceSchedule(preview.row?.value, shown),
          )}
          <Text style={note}>
            Speichern ersetzt nur die Space-Zeiten und Auswahl in deinem Alo-Konto. Eine neuere
            Änderung wird nicht überschrieben.
          </Text>
        </>
      )}
      {notice && (
        <Text accessibilityLiveRegion="polite" style={note}>
          {notice}
        </Text>
      )}
    </View>
  );
}
