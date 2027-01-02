import React, { useEffect, useRef, useState } from "react";
import { View, Text, Pressable, useTheme } from "./Theme";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { createNativeReplyAccount, sameMiraReply } from "./native-reply-account";
import {
  normalizeMiraReplyPreferences,
  miraReplyPreferenceExample,
} from "./mira-reply-preferences";

const fields = [
  [
    "length",
    "Antwortlänge",
    [
      ["standard", "Standard"],
      ["short", "Kurz"],
      ["detailed", "Ausführlich"],
    ],
  ],
  [
    "language",
    "Antwortsprache",
    [
      ["de", "Deutsch"],
      ["en", "Englisch"],
    ],
  ],
  [
    "address",
    "Ansprache",
    [
      [undefined, "Standard"],
      ["informal", "Du"],
      ["formal", "Sie"],
      ["neutral", "Ohne direkte Anrede"],
    ],
  ],
  [
    "tone",
    "Ton",
    [
      [undefined, "Standard"],
      ["friendly", "Freundlich"],
      ["focused", "Direkt"],
      ["professional", "Professionell"],
    ],
  ],
];
const sub = { color: "#b9b9b9", fontSize: 13, lineHeight: 19 };
const title = {
  color: "#fafafa",
  fontSize: 15,
  fontWeight: "600",
  lineHeight: 21,
};
const failures = {
  guest: "Bitte mit einem regulären Alo-Konto anmelden.",
  conflict: "Ein anderes Gerät hat den Antwortstil geändert. Lade die Kontoeinstellung erneut.",
  unconfirmed: "Speicherung nicht bestätigt. Bitte erst neu laden.",
  unavailable: "Kontoeinstellung nicht verfügbar. Bitte erneut laden.",
};

function Button({ label, press, disabled, selected, main }) {
  const { light } = useTheme();
  const active = selected || main;
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{
        disabled: !!disabled,
        ...(selected !== undefined ? { selected } : {}),
      }}
      disabled={disabled}
      onPress={press}
      style={{
        minHeight: 44,
        borderRadius: 12,
        paddingVertical: 9,
        paddingHorizontal: 12,
        justifyContent: "center",
        backgroundColor: active ? (light ? "#171717" : "#fafafa") : light ? "#ededed" : "#282828",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text
        originalColors
        style={{
          fontSize: 14,
          fontWeight: "600",
          color: active ? (light ? "white" : "#171717") : light ? "#171717" : "#fafafa",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function NativeMiraReplySettings({ client, account, current, receipt }) {
  const { light } = useTheme();
  const live = useRef(true);
  const allowed = () => live.current && current() && account.current();
  const [controller] = useState(() =>
    createNativeReplyAccount(client, { ...account, current: allowed }),
  );
  const [snapshot, setSnapshot] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [field, setField] = useState(null);
  const [preview, setPreview] = useState(false);
  const running = useRef(false);
  const dirty = snapshot && draft && !sameMiraReply(snapshot.value, draft);
  async function load() {
    if (!allowed() || running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await controller.read();
      if (!allowed()) return;
      if (result.status !== "ready") {
        setSnapshot(null);
        setDraft(null);
        setMessage(failures[result.status] || failures.unavailable);
        return;
      }
      const saved = normalizeMiraReplyPreferences(result.row?.value);
      setSnapshot({ revision: result.row?.revision ?? 0, value: saved });
      setDraft(saved);
      setMessage(
        result.row
          ? "Antwortstil im Konto geladen."
          : "Keine Kontoeinstellung vorhanden. Standardauswahl.",
      );
    } finally {
      running.current = false;
      if (allowed()) setBusy(false);
    }
  }
  useEffect(() => {
    live.current = true;
    void load();
    return () => {
      live.current = false;
    };
  }, []);
  async function save() {
    if (!allowed() || running.current || !dirty) return;
    running.current = true;
    setBusy(true);
    setField(null);
    setMessage("");
    try {
      const result = await controller.save(draft, snapshot.revision);
      if (!allowed()) return;
      if (result.status !== "saved" && result.status !== "unchanged") {
        setSnapshot(null);
        setMessage(failures[result.status] || failures.unavailable);
        return;
      }
      const value = normalizeMiraReplyPreferences(result.row.value);
      setSnapshot({ revision: result.row.revision, value });
      setDraft(value);
      setMessage("Antwortstil im Konto gespeichert.");
    } finally {
      running.current = false;
      if (allowed()) setBusy(false);
    }
  }
  const example = miraReplyPreferenceExample(draft);
  const replyStatus =
    receipt?.owner === account.owner && receipt?.epoch === account.epoch
      ? receipt.replyStyle
      : null;
  return (
    <View style={{ gap: 12 }}>
      <Text style={title}>Antwortstil</Text>
      <Text style={sub}>
        Für normale Mira-Chats. Die Auswahl wird im Alo-Konto gespeichert. Nicht für Nexus oder
        App-Entwürfe.
      </Text>
      {snapshot &&
        draft &&
        fields.map(([key, label, options]) => (
          <View key={key} style={{ gap: 5 }}>
            <Text style={sub}>{label}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ expanded: field === key, disabled: busy }}
              disabled={busy}
              onPress={() => {
                if (allowed()) setField(field === key ? null : key);
              }}
              style={{
                minHeight: 46,
                borderRadius: 13,
                paddingHorizontal: 12,
                borderWidth: 1,
                borderColor: light ? "#d8d8d8" : "#424242",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Text style={title}>{options.find(([value]) => value === draft[key])?.[1]}</Text>
              <ChevronRight size={16} color={light ? "#555" : "#aaa"} />
            </Pressable>
            {field === key &&
              options.map(([value, name]) => (
                <Button
                  key={name}
                  label={name}
                  selected={value === draft[key]}
                  disabled={busy}
                  press={() => {
                    if (!allowed()) return;
                    setDraft(normalizeMiraReplyPreferences({ ...draft, [key]: value }));
                    setField(null);
                    setMessage("");
                  }}
                />
              ))}
          </View>
        ))}
      {snapshot && draft && (
        <>
          <Button
            label="Antwortstil ansehen"
            disabled={busy}
            press={() => {
              if (allowed()) setPreview(!preview);
            }}
          />
          {preview && (
            <View
              style={{
                gap: 5,
                padding: 12,
                borderRadius: 13,
                backgroundColor: light ? "#ededed" : "#1c1c1c",
              }}
            >
              <Text style={sub}>
                {dirty
                  ? "Vorschau der noch nicht gespeicherten Auswahl"
                  : "Vorschau der gespeicherten Auswahl"}
              </Text>
              <Text style={sub}>Festes Beispiel · keine echte KI-Antwort</Text>
              <Text style={title}>{example.question}</Text>
              <Text style={sub}>{example.answer}</Text>
            </View>
          )}
          <Button label="Übernehmen" main disabled={busy || !dirty} press={save} />
          <Button
            label="Änderungen verwerfen"
            disabled={busy || !dirty}
            press={() => {
              if (allowed()) {
                setDraft(snapshot.value);
                setField(null);
                setMessage("");
              }
            }}
          />
        </>
      )}
      {!snapshot && draft && (
        <Text style={sub}>
          Ein unbestätigter Entwurf wird nicht erneut automatisch gespeichert.
        </Text>
      )}
      {!snapshot && !busy && <Button label="Kontoeinstellung erneut laden" press={load} />}
      {busy && <Text style={sub}>Kontoeinstellung wird geprüft …</Text>}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {message}
        </Text>
      )}
      <Text style={sub}>
        {replyStatus === "account"
          ? "Letzte Online-Antwort: Kontostil vom Server bestätigt."
          : replyStatus === "default"
            ? "Letzte Online-Antwort: Standardstil bestätigt."
            : replyStatus === "unavailable"
              ? "Letzte Online-Antwort: Kontostil nicht verfügbar; Standardstil."
              : "Nutzung des Kontostils in einer Android-Online-Antwort noch nicht vom Server bestätigt."}
      </Text>
    </View>
  );
}
