import React, { useEffect, useRef, useState } from "react";
import { Modal, KeyboardAvoidingView, Platform, Alert } from "react-native";
import { randomUUID } from "expo-crypto";
import { SafeAreaView, ScrollView, Text, TextInput, View, useTheme } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { nativeToolColors } from "./app-icon-colors";
import { inboxShelf } from "./NativePromptShelf";
import { incomingShareCurrent, validIncomingText } from "./native-incoming-share";

const field = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: "#ffffff24",
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 10,
  fontSize: 16,
  color: "#fafafa",
};
const label = { fontSize: 15, fontWeight: "600", color: "#fafafa" };
const note = { fontSize: 13, lineHeight: 19, color: "#bbb" };

function suggestedTitle(text) {
  return (
    text
      .split(/\r?\n/, 1)[0]
      .replace(/[\x00-\x1f\x7f]/g, " ")
      .trim()
      .slice(0, 70)
      .trim() || "Geteilter Text"
  );
}

export function NativeShareReview({
  record,
  account,
  accountLabel,
  isPending,
  finish,
  store = inboxShelf,
}) {
  if (!incomingShareCurrent(record, account) || isPending?.(record) !== true) return null;
  return (
    <Review
      key={record.id + ":" + record.epoch}
      {...{ record, account, accountLabel, isPending, finish, store }}
    />
  );
}

function Review({ record, account, accountLabel, isPending, finish, store }) {
  const { light } = useTheme();
  const tone = nativeToolColors(180, light);
  const [title, setTitle] = useState(() => suggestedTitle(record.text));
  const [text, setText] = useState(record.text);
  const [tag, setTag] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const alive = useRef(true),
    lock = useRef(false),
    lease = useRef({ account, isPending, finish });
  lease.current = { account, isPending, finish };
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const current = () =>
    alive.current &&
    incomingShareCurrent(record, lease.current.account) &&
    lease.current.isPending?.(record) === true;
  const valid =
    title.trim().length > 0 &&
    title.trim().length <= 150 &&
    !/[\x00-\x1f\x7f]/.test(title.trim()) &&
    validIncomingText(text) &&
    tag.trim().length <= 60 &&
    !/[\x00-\x1f\x7f]/.test(tag.trim());
  async function save() {
    if (!current() || lock.current || !valid) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await store.change(
        record.owner,
        current,
        {
          id: randomUUID(),
          version: "",
          title: title.trim(),
          text,
          tag: tag.trim(),
        },
        randomUUID(),
      );
      if (!current()) return;
      if (lease.current.finish(record) === true)
        Alert.alert("In Sharebox gespeichert", "Den Eintrag findest du in deinen Alo-Werkzeugen.");
    } catch (e) {
      if (current())
        setError(
          "Der Text konnte nicht gespeichert werden. Vorhandene Einträge bleiben unverändert.",
        );
    } finally {
      lock.current = false;
      if (current()) setBusy(false);
    }
  }
  function cancel() {
    if (current() && !lock.current) lease.current.finish(record);
  }
  if (!current()) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={cancel}>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#00000099" }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={{ flex: 1, justifyContent: "center", padding: 16 }}
        >
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: "#181818",
              borderRadius: 24,
              maxWidth: 480,
              width: "100%",
              alignSelf: "center",
              maxHeight: "100%",
              overflow: "hidden",
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 20, gap: 12 }}
            >
              <Text accessibilityRole="header" style={{ ...label, fontSize: 21 }}>
                Mit Alo geteilt
              </Text>
              <Text style={note}>
                Nur wenn du speicherst, landet der Text in der privaten Sharebox dieses Kontos.
                Links bleiben Text; nichts wird geöffnet, an Mira gesendet oder hochgeladen.
              </Text>
              <Text style={note}>
                Speichern in: {accountLabel || "Aktuell angemeldetes Alo-Konto"}
              </Text>
              <Text style={label}>Titel</Text>
              <TextInput
                value={title}
                onChangeText={(v) => {
                  if (current()) setTitle(v);
                }}
                editable={!busy}
                accessibilityLabel="Titel des geteilten Texts"
                maxLength={150}
                style={field}
              />
              <Text style={label}>Text oder Link</Text>
              <TextInput
                value={text}
                onChangeText={(v) => {
                  if (current()) setText(v);
                }}
                editable={!busy}
                accessibilityLabel="Geteilter Text"
                maxLength={2000}
                multiline
                style={{ ...field, minHeight: 112, textAlignVertical: "top" }}
              />
              <Text style={label}>Ordner (optional)</Text>
              <TextInput
                value={tag}
                onChangeText={(v) => {
                  if (current()) setTag(v);
                }}
                editable={!busy}
                accessibilityLabel="Ordner des geteilten Texts"
                maxLength={60}
                placeholder="Zum Beispiel Schule"
                placeholderTextColor="#999"
                style={field}
              />
              {!!error && (
                <Text accessibilityLiveRegion="polite" style={note}>
                  {error}
                </Text>
              )}
              <ToolButton
                label="In Sharebox speichern"
                main
                tone={tone}
                disabled={busy || !valid}
                onPress={() => void save()}
              />
              <ToolButton label="Verwerfen" tone={tone} disabled={busy} onPress={cancel} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
