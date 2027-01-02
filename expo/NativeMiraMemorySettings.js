import React, { useEffect, useRef, useState } from "react";
import { randomUUID } from "expo-crypto";
import { View, Text, TextInput, Pressable, useTheme } from "./Theme";
import {
  createNativeMiraMemoryAccount,
  MEMORY_MAX,
  MEMORY_TEXT_MAX,
} from "./native-mira-memory-account";

const sub = { color: "#b9b9b9", fontSize: 14, lineHeight: 20 };
const title = { color: "#fafafa", fontSize: 16, fontWeight: "600", lineHeight: 22 };
const statusText = {
  guest: "Melde dich mit einem regulären Alo-Konto an.",
  unavailable: "Kontonotizen konnten nicht geladen werden.",
  unconfirmed:
    "Aktion nicht bestätigt. Lade die Kontonotizen erneut, bevor du es erneut versuchst.",
  conflict: "Die Notiz wurde woanders geändert oder gelöscht. Bitte neu laden.",
  duplicate: "Diese Notiz ist bereits vorhanden.",
  full: "Bis zu 40 Notizen sind möglich. Bitte verwalte vorhandene Notizen.",
  invalid: "Bitte eine gültige Notiz mit höchstens 280 Zeichen eingeben.",
};
function Button({
  label,
  accessibilityLabel = label,
  press,
  disabled = false,
  main = false,
  danger = false,
}) {
  const { light } = useTheme();
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={press}
      style={{
        minHeight: 44,
        borderRadius: 12,
        paddingHorizontal: 13,
        paddingVertical: 9,
        justifyContent: "center",
        alignItems: "center",
        opacity: disabled ? 0.5 : 1,
        backgroundColor: main ? (light ? "#171717" : "#fafafa") : light ? "#ededed" : "#282828",
      }}
    >
      <Text
        originalColors
        style={{
          fontWeight: "600",
          fontSize: 14,
          color: danger
            ? "#e05d5d"
            : main
              ? light
                ? "white"
                : "#171717"
              : light
                ? "#171717"
                : "#fafafa",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function NativeMiraMemorySettings({ client, account, current }) {
  const { light } = useTheme();
  const live = useRef(true),
    running = useRef(false);
  const allowed = () => live.current && current() && account.current();
  const [controller] = useState(() =>
    createNativeMiraMemoryAccount(client, { ...account, current: allowed }, randomUUID),
  );
  const [notes, setNotes] = useState(null),
    [draft, setDraft] = useState(""),
    [editing, setEditing] = useState(null),
    [deleting, setDeleting] = useState(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      controller.forget();
    };
  }, [controller]);
  function reset() {
    setDraft("");
    setEditing(null);
    setDeleting(null);
  }
  async function perform(action, success) {
    if (!allowed() || running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await action();
      if (!allowed()) return;
      if (result.status === "ready" || result.status === "saved" || result.status === "deleted") {
        setNotes(result.notes);
        reset();
        setMessage(success);
      } else {
        if (["unconfirmed", "conflict", "unavailable", "guest"].includes(result.status)) {
          setNotes(null);
          setDeleting(null);
          setEditing(null);
        }
        setMessage(statusText[result.status] || "Vorgang nicht bestätigt.");
      }
    } finally {
      running.current = false;
      if (allowed()) setBusy(false);
    }
  }
  function edit(note) {
    if (!allowed() || busy) return;
    setEditing(note);
    setDeleting(null);
    setDraft(note.text);
    setMessage("");
  }
  function requestDelete(note) {
    if (!allowed() || busy) return;
    setDeleting(note);
    setEditing(null);
    setDraft("");
    setMessage("");
  }
  const locked = busy || !notes;
  return (
    <View style={{ gap: 12 }}>
      <Text style={title}>Kontonotizen für Mira</Text>
      <Text style={sub}>
        Du entscheidest, welche Erinnerungen im Alo-Konto stehen. Android kann diese Notizen
        anzeigen, bearbeiten und löschen; sie werden in der Android-Chat-Antwort noch nicht
        automatisch verwendet. Keine Passwörter oder API-Schlüssel speichern.
      </Text>
      <Button
        label={notes ? "Kontonotizen neu laden" : "Kontonotizen laden"}
        disabled={busy || !!deleting || !!editing || (!!notes && !!draft.trim())}
        press={() =>
          perform(() => controller.read(), "Kontonotizen aus dem eigenen Konto geladen.")
        }
      />
      {notes && (
        <>
          <Text style={sub}>
            {notes.length} von {MEMORY_MAX} Notizen
          </Text>
          <Text style={title}>{editing ? "Notiz bearbeiten" : "Neue Notiz"}</Text>
          <TextInput
            accessibilityLabel="Erinnerungstext"
            style={{
              color: light ? "#171717" : "#fafafa",
              borderWidth: 1,
              borderColor: light ? "#d7d7d7" : "#404040",
              borderRadius: 13,
              minHeight: 76,
              textAlignVertical: "top",
              padding: 12,
              fontSize: 15,
            }}
            multiline
            maxLength={MEMORY_TEXT_MAX}
            value={draft}
            editable={!locked && !deleting}
            placeholder="Was soll Mira sich merken?"
            onChangeText={(value) => {
              if (allowed()) setDraft(value);
            }}
          />
          <Text style={sub}>
            {draft.length}/{MEMORY_TEXT_MAX} Zeichen
          </Text>
          <Button
            main
            label={editing ? "Änderung speichern" : "Notiz im Konto speichern"}
            disabled={
              locked ||
              !!deleting ||
              !draft.trim() ||
              (editing
                ? draft.trim().replace(/\s+/g, " ") === editing.text
                : notes.length >= MEMORY_MAX)
            }
            press={() =>
              perform(
                () => controller.save(draft, editing),
                "Notiz im Konto gespeichert und bestätigt.",
              )
            }
          />
          {(editing || draft.trim()) && (
            <Button
              label="Entwurf verwerfen"
              disabled={busy}
              press={() => {
                if (allowed()) reset();
              }}
            />
          )}
          {!notes.length && <Text style={sub}>Noch keine Kontonotizen.</Text>}
          {notes.map((note) => (
            <View
              key={note.id}
              style={{
                gap: 7,
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderColor: light ? "#e1e1e1" : "#393939",
              }}
            >
              <Text style={title}>{note.text}</Text>
              <Text style={sub}>{note.source === "suggested" ? "Vorgeschlagen" : "Manuell"}</Text>
              {deleting?.id === note.id ? (
                <View style={{ gap: 6 }}>
                  <Text style={sub}>
                    Diese einzelne Notiz endgültig aus dem Alo-Konto löschen? Andere Geräte können
                    sie nach dem Abgleich nicht mehr verwenden.
                  </Text>
                  <Button
                    danger
                    main
                    label="Notiz endgültig löschen"
                    disabled={busy}
                    press={() =>
                      perform(
                        () => controller.remove(deleting),
                        "Notiz im Konto gelöscht und bestätigt.",
                      )
                    }
                  />
                  <Button
                    label="Abbrechen"
                    disabled={busy}
                    press={() => {
                      if (allowed()) setDeleting(null);
                    }}
                  />
                </View>
              ) : (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                  <Button
                    label="Bearbeiten"
                    accessibilityLabel={"Notiz bearbeiten: " + note.id}
                    disabled={busy || !!deleting || !!editing || !!draft.trim()}
                    press={() => edit(note)}
                  />
                  <Button
                    label="Löschen"
                    accessibilityLabel={"Notiz löschen: " + note.id}
                    danger
                    disabled={busy || !!deleting || !!editing || !!draft.trim()}
                    press={() => requestDelete(note)}
                  />
                </View>
              )}
            </View>
          ))}
        </>
      )}
      {busy && <Text style={sub}>Konto wird geprüft …</Text>}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {message}
        </Text>
      )}
    </View>
  );
}
