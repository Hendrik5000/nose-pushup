import React, { useEffect, useRef, useState } from "react";
import { Share } from "react-native";
import * as vault from "expo-secure-store";
import { Text, View } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { createPromptShelf } from "./native-prompt-shelf";
import { createBodyStore } from "./native-body";
import { createFoodStore } from "./native-food";
import { nativeDailyStore } from "./native-daily-store";
import {
  LOCAL_EXPORT_AREAS,
  LOCAL_DAILY_EXPORT_AREAS,
  collectNativeLocalExport,
  localExportShareable,
} from "./native-local-export";

const readers = Object.freeze({
  prompts: createPromptShelf(vault).read,
  travel: createPromptShelf(vault, "travel").read,
  inbox: createPromptShelf(vault, "inbox").read,
  shortcuts: createPromptShelf(vault, "shortcuts").read,
  body: createBodyStore(vault).read,
  food: createFoodStore(vault).read,
  ...Object.fromEntries(
    LOCAL_DAILY_EXPORT_AREAS.map(({ id }) => [
      id,
      (uid, current) => nativeDailyStore.read(uid, id, current),
    ]),
  ),
});
const sharePayload = (message) => Share.share({ message });
const note = { color: "#bbb", fontSize: 13, lineHeight: 19 };
export function NativePrivacy({
  uid,
  current,
  tone,
  openSettings,
  localReaders = readers,
  share = sharePayload,
  now,
}) {
  const [readyScope, setReadyScope] = useState(null),
    [ids, setIds] = useState([]),
    [result, setResult] = useState(null),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const scope = useRef(null),
    latest = useRef(current),
    lock = useRef(null),
    chosen = useRef([]),
    prepared = useRef(null);
  latest.current = current;
  if (!scope.current || scope.current.uid !== uid || scope.current.readers !== localReaders)
    scope.current = { uid, readers: localReaders, active: false };
  const issued = scope.current;
  const allowed = () => issued === scope.current && issued.active && current() && latest.current();
  useEffect(() => {
    issued.active = true;
    chosen.current = [];
    lock.current = null;
    prepared.current = null;
    setIds([]);
    setResult(null);
    setBusy(false);
    setStatus("");
    setReadyScope(issued);
    return () => {
      issued.active = false;
    };
  }, [issued]);
  if (readyScope !== issued || !allowed()) return null;
  function toggle(id) {
    if (!allowed() || lock.current) return;
    const next = chosen.current.includes(id)
      ? chosen.current.filter((x) => x !== id)
      : [...chosen.current, id];
    chosen.current = next;
    prepared.current = null;
    setIds(next);
    setResult(null);
    setStatus("");
  }
  async function prepare() {
    if (!allowed() || lock.current || !chosen.current.length) return;
    const token = {};
    lock.current = token;
    prepared.current = null;
    setBusy(true);
    setResult(null);
    setStatus("");
    try {
      const loaded = await collectNativeLocalExport({
        uid,
        current: allowed,
        ids: [...chosen.current],
        readers: localReaders,
        now,
      });
      if (allowed() && lock.current === token && loaded) {
        prepared.current = loaded;
        setResult(loaded);
      }
    } catch (error) {
      if (allowed() && lock.current === token)
        setStatus(error?.message || "Export konnte nicht vorbereitet werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  async function sharePrepared() {
    if (
      lock.current ||
      prepared.current !== result ||
      !localExportShareable(result, uid, allowed, chosen.current)
    )
      return;
    const token = {};
    lock.current = token;
    setBusy(true);
    try {
      if (!allowed()) return;
      await share(result.payload);
      if (allowed() && lock.current === token) {
        prepared.current = null;
        setResult(null);
        setStatus("Freigabedialog geschlossen. Es wurde nichts automatisch hochgeladen.");
      }
    } catch {
      if (allowed() && lock.current === token)
        setStatus("Android-Freigabe konnte nicht geöffnet werden.");
    } finally {
      if (allowed() && lock.current === token) {
        lock.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ fontWeight: "700", fontSize: 17 }}>Freigaben & Berechtigungen</Text>
      <ToolButton
        label="Aktivität mit Freunden teilen"
        tone={tone}
        onPress={() => {
          if (allowed() && !lock.current) openSettings?.("privacy");
        }}
        disabled={busy || !openSettings}
      />
      <ToolButton
        label="Android-App-Berechtigungen"
        tone={tone}
        onPress={() => {
          if (allowed() && !lock.current) openSettings?.("security");
        }}
        disabled={busy || !openSettings}
      />
      <Text style={note}>
        Die eigentlichen Freigaben bleiben in deinen Kontoeinstellungen. Der Android-Werkzeugexport
        hat keinen Einfluss auf die Web-Synchronisierung.
      </Text>
      <Text style={{ fontWeight: "700", fontSize: 17 }}>Lokale Werkzeugdaten exportieren</Text>
      <Text style={note}>
        Wähle die Bereiche, die du bewusst auslesen möchtest. Die Vorschau zeigt nur Anzahl und
        Lesestatus. Der JSON-Text enthält die privaten Texte und Messwerte unverschlüsselt; wähle
        den Empfänger im Android-Freigabedialog selbst.
      </Text>
      <View style={{ gap: 6 }}>
        {LOCAL_EXPORT_AREAS.map((area, index) => (
          <View key={area.id} style={{ gap: 6 }}>
            {index === LOCAL_EXPORT_AREAS.length - LOCAL_DAILY_EXPORT_AREAS.length && (
              <Text accessibilityRole="header" style={{ fontWeight: "700", marginTop: 8 }}>
                Alltag, Schule und Training
              </Text>
            )}
            <ToolButton
              label={area.label}
              tone={tone}
              selected={ids.includes(area.id)}
              disabled={busy}
              onPress={() => toggle(area.id)}
            />
          </View>
        ))}
      </View>
      <ToolButton
        main
        label="Export vorbereiten"
        tone={tone}
        disabled={busy || !ids.length}
        onPress={prepare}
      />
      {result && result.uid === uid && (
        <View style={{ gap: 8 }}>
          <Text style={{ fontWeight: "700" }}>Exportvorschau</Text>
          {result.summary.map((area) => (
            <View
              key={area.id}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <Text style={{ flex: 1 }}>{area.label}</Text>
              <Text style={note}>{area.ok ? area.count + " Einträge" : "Nicht lesbar"}</Text>
            </View>
          ))}
          <ToolButton
            main
            label="JSON im Android-Freigabedialog teilen"
            tone={tone}
            disabled={busy || !localExportShareable(result, uid, allowed, ids)}
            onPress={sharePrepared}
          />
          <ToolButton
            label="Vorschau verwerfen"
            tone={tone}
            disabled={busy}
            onPress={() => {
              if (allowed() && !lock.current) {
                prepared.current = null;
                setResult(null);
                setStatus("");
              }
            }}
          />
        </View>
      )}
      {!!status && (
        <Text accessibilityLiveRegion="polite" style={note}>
          {status}
        </Text>
      )}
      <Text style={note}>
        Nur diese vierzehn ausdrücklich auswählbaren lokalen Werkzeugbereiche. Cloud-Export, Löschen
        und Web-Synchronisierung bleiben hier noch nicht verfügbar. Der API-Schlüsseltresor,
        Standort und andere Gerätespeicher werden nicht ausgelesen. Selbst eingetragene Geheimnisse
        können im Export enthalten sein.
      </Text>
    </View>
  );
}
