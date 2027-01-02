import { answerNativeMiraLocal } from "./mira-local-turn";
import { validCodeRepository } from "./work-repository";
import React, { useEffect, useRef, useState } from "react";
import { Modal, AppState, KeyboardAvoidingView, NativeModules } from "react-native";
import {
  SafeAreaView,
  Text,
  TextInput,
  ScrollView,
  View,
  LinearGradient,
  Pressable,
  Tint,
  useTheme,
} from "./Theme";
import Arrow from "lucide-react-native/icons/arrow-up";
import Square from "lucide-react-native/icons/square";
import Back from "lucide-react-native/icons/arrow-left";
import New from "lucide-react-native/icons/message-square-plus";
import Plus from "lucide-react-native/icons/plus";
import Settings from "lucide-react-native/icons/settings-2";
import { PeakLand, CityLand } from "./WorkScenes";
import { morning, night } from "./palette";
import { Answer, Question } from "./Answer";
import { db } from "./client";
import { askMira } from "./mira-request";
import { CODE_SKILLS, MAX_PINNED_SKILLS, SKILL_GROUPS, withSkills } from "./work-skills";
import { useLocal } from "./MarketBlocks";

const ink = { fontSize: 16, fontWeight: "600", color: "#f8f8f8" };
const sub = { fontSize: 13, lineHeight: 19, color: "#c1c4cb" };
const row = { flexDirection: "row", alignItems: "center", gap: 6 };
const center = { justifyContent: "center", alignItems: "center" };
const panel = { borderRadius: 18, backgroundColor: "#19191b", gap: 10, padding: 14 };
function Action({ name, icon, act, disabled, active }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      onPress={act}
      disabled={disabled}
      style={{
        ...center,
        minWidth: 44,
        minHeight: 44,
        borderRadius: 22,
        backgroundColor: active ? "#badcff" : icon ? "transparent" : "#ffffff12",
        opacity: disabled ? 0.45 : 1,
        paddingHorizontal: icon ? 0 : 12,
      }}
    >
      {icon ? (
        <Tint icon={icon} size={21} color={active ? "#111" : "#f8f8f8"} />
      ) : (
        <Text style={{ ...ink, fontSize: 14, color: active ? "#111" : ink.color }}>{name}</Text>
      )}
    </Pressable>
  );
}
export async function savedRepository(client, uid, current) {
  if (!uid || !current()) return null;
  const auth = await client.auth.getUser();
  if (!current() || auth.error || auth.data?.user?.id !== uid) return null;
  const key = "alo-code-repository";
  const { data, error } = await client
    .from("alo_account_preferences")
    .select("user_id,key,value")
    .eq("user_id", uid)
    .eq("key", key)
    .limit(2);
  if (!current() || error || data?.length !== 1) return null;
  const row = data[0];
  return row?.user_id === uid && row.key === key && validCodeRepository(row.value)
    ? row.value
    : null;
}
export function workPrompt(mode, input, skills) {
  if (!input.trim()) throw Error("Bitte einen Auftrag eingeben.");
  const task = mode === "code" ? withSkills(input.trim(), skills) : input.trim();
  const text =
    (mode === "code"
      ? "Erstelle für den folgenden Auftrag einen konkreten, prüfbaren Codevorschlag mit Tests. Du hast keinen Repositoryzugriff und darfst keine Ausführung behaupten. Frage bei fehlendem Quelltext gezielt nach."
      : "Bearbeite das folgende Ziel. Gliedere es in konkrete Schritte und arbeite die hier möglichen Schritte aus. Kennzeichne offene Schritte. Du hast keine externen Werkzeuge und darfst keine externen Aktionen behaupten.") +
    "\n\n" +
    task;
  if (text.length > 6000) throw Error("Bitte kürze den Auftrag oder wähle weniger Skills.");
  return text;
}
export function WorkBackdrop({ mode, light }) {
  const Land = mode === "code" ? CityLand : PeakLand;
  return (
    <LinearGradient
      originalColors
      colors={(light ? morning : night).sky}
      style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }}
      pointerEvents="none"
    >
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "48%" }}>
        <Land light={light} />
      </View>
    </LinearGradient>
  );
}
const validTasks = (v) =>
  Array.isArray(v) && v.length <= 12 && v.every((s) => typeof s === "string" && s.length <= 500);
export function NativeWork({ mode, uid, account, close, settings }) {
  const { light } = useTheme(),
    code = mode === "code";
  const [draft, write] = useState(""),
    [turns, setTurns] = useState([]),
    [menu, show] = useState(false),
    [skills, choose] = useState([]),
    [running, mark] = useState(false),
    [notice, report] = useState(""),
    [confirm, setConfirmation] = useState(null),
    [repository, setRepository] = useState(null);
  const latest = useRef(null),
    picking = useRef(false),
    draftVersion = useRef(0);
  function ask(value) {
    latest.current = value;
    setConfirmation(value);
  }
  async function insertFile() {
    if (!current() || picking.current || request.current) return;
    picking.current = true;
    const version = draftVersion.current;
    ask(null);
    try {
      const file = await NativeModules.AloTextPicker.pick();
      if (!current() || !file || version !== draftVersion.current || request.current) return;
      const next = [draft, file].filter(Boolean).join("\n\n");
      if (next.length > 5500) {
        report("Text zu lang. Bitte füge nur den relevanten Ausschnitt ein.");
        return;
      }
      change(next);
      show(false);
      report("Text eingefügt. Prüfe ihn vor dem Senden auf vertrauliche Daten.");
    } catch {
      if (current()) report("Textdatei konnte nicht gelesen werden.");
    } finally {
      picking.current = false;
    }
  }
  const [tasks, save, ready] = useLocal("work." + mode + "." + uid, [], validTasks);
  const request = useRef(null),
    live = useRef(true),
    scroll = useRef(null);
  const current = () => live.current && account?.owner === uid && account.current();
  function stop() {
    request.current?.abort();
    request.current = null;
    mark(false);
    ask(null);
  }
  useEffect(() => {
    live.current = true;
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") stop();
    });
    return () => {
      live.current = false;
      request.current?.abort();
      sub.remove();
    };
  }, []);
  function change(value) {
    draftVersion.current++;
    write(value);
    ask(null);
    report("");
  }
  function prepare() {
    if (!current() || running) return;
    try {
      const content = workPrompt(mode, draft, skills);
      ask({ content, draft, skills, local: code ? null : answerNativeMiraLocal(draft) });
      show(false);
      report("");
    } catch (e) {
      report(e.message);
    }
  }
  async function start() {
    if (
      !current() ||
      request.current ||
      !confirm ||
      latest.current !== confirm ||
      confirm.draft !== draft ||
      confirm.skills !== skills
    )
      return;
    const controller = new AbortController();
    request.current = controller;
    mark(true);
    ask(null);
    const valid = () => current() && request.current === controller && !controller.signal.aborted;
    try {
      const reply =
        confirm.local ??
        (await askMira(
          db,
          uid,
          turns
            .filter((t) => !t.local)
            .flatMap((t) => [
              { role: "user", content: t.task },
              { role: "assistant", content: t.reply },
            ]),
          confirm.content,
          controller.signal,
          undefined,
          { account, onReceipt: () => {} },
        ));
      if (!valid()) return;
      setTurns((old) => [...old, { task: draft.trim(), reply, local: confirm.local !== null }]);
      write("");
      choose([]);
    } catch {
      if (valid())
        report("Mira konnte den Auftrag nicht abschließen. Prüfe Verbindung und KI-Zugang.");
    } finally {
      if (valid()) {
        request.current = null;
        mark(false);
      }
    }
  }
  function remember() {
    const task = draft.trim();
    if (!current() || !ready || !task) return;
    if (task.length > 500 || (!tasks.includes(task) && tasks.length >= 12)) {
      report("Bis zu 12 Aufträge mit je 500 Zeichen sind möglich.");
      return;
    }
    save([task, ...tasks.filter((x) => x !== task)]);
    report("Auf diesem Gerät gemerkt.");
  }
  const name = code ? "Mira Code" : "Mira Agent";
  const empty = !turns.length && !menu;
  return (
    <Modal
      visible
      animationType="slide"
      onRequestClose={() => {
        if (menu) show(false);
        else if (confirm) ask(null);
        else close();
      }}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
          {empty && <WorkBackdrop mode={mode} light={light} />}
          <View style={{ ...row, paddingHorizontal: 8 }}>
            <Action name="Zurück" icon={Back} act={close} />
            <View style={{ ...center, flex: 1 }}>
              <Text style={ink}>{name}</Text>
              <Text style={sub}>
                {code
                  ? repository
                    ? repository + " · nicht verbunden"
                    : "Noch nicht verbunden"
                  : "Gemini 3.1 Flash-Lite"}
              </Text>
            </View>
            <Action
              name="Neu anfangen"
              icon={New}
              disabled={running}
              act={() => {
                setTurns([]);
                change("");
                choose([]);
                show(false);
              }}
            />
            <Action name="Mira-Einstellungen" icon={Settings} disabled={running} act={settings} />
          </View>
          <ScrollView
            ref={scroll}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => {
              if (!menu && turns.length) scroll.current?.scrollToEnd({ animated: true });
            }}
            contentContainerStyle={{
              padding: 16,
              gap: 12,
              flexGrow: 1,
              justifyContent: empty ? "center" : "flex-start",
            }}
          >
            {menu ? (
              <View style={panel}>
                <Action name="Textdatei einfügen" act={insertFile} />
                {code ? (
                  <>
                    <Action
                      name="Repository aus Alo-Konto lesen"
                      act={async () => {
                        const value = await savedRepository(db, uid, current).catch(() => null);
                        if (current()) {
                          setRepository(value);
                          report(
                            value
                              ? "Nur der Name wurde geladen. Kein Zugriff auf Repository-Dateien."
                              : "Kein bestätigtes Repository verfügbar.",
                          );
                        }
                      }}
                    />
                    {!!repository && (
                      <Text selectable style={sub}>
                        {repository}
                      </Text>
                    )}
                  </>
                ) : (
                  <Action
                    name="1RM berechnen"
                    act={() => {
                      change("1RM 60 kg x 5");
                      show(false);
                    }}
                  />
                )}
                <Text style={ink}>Gemerkte Aufträge</Text>
                <Action name="Auftrag merken" act={remember} disabled={!ready || !draft.trim()} />
                {tasks.map((t, i) => (
                  <View key={i} style={row}>
                    <Pressable
                      accessibilityRole="button"
                      style={{ flex: 1, minHeight: 44 }}
                      onPress={() => {
                        change(t);
                        show(false);
                      }}
                    >
                      <Text style={sub}>{t}</Text>
                    </Pressable>
                    <Action name="Entfernen" act={() => save(tasks.filter((x) => x !== t))} />
                  </View>
                ))}
                {code && (
                  <>
                    <Text style={ink}>Skills vorgeben</Text>
                    <Text style={sub}>Bis zu {MAX_PINNED_SKILLS} für den nächsten Auftrag</Text>
                    {SKILL_GROUPS.map((group) => (
                      <View key={group} style={{ gap: 6 }}>
                        <Text style={ink}>{group}</Text>
                        {CODE_SKILLS.filter((s) => s.group === group).map((s) => {
                          const on = skills.includes(s.id);
                          return (
                            <Pressable
                              key={s.id}
                              accessibilityRole="checkbox"
                              accessibilityState={{ checked: on }}
                              disabled={!on && skills.length >= MAX_PINNED_SKILLS}
                              style={{
                                padding: 12,
                                borderRadius: 14,
                                backgroundColor: on ? "#204568" : "#ffffff0a",
                              }}
                              onPress={() => {
                                ask(null);
                                choose(on ? skills.filter((x) => x !== s.id) : [...skills, s.id]);
                              }}
                            >
                              <Text style={ink}>
                                {on ? "✓ " : ""}
                                {s.name}
                              </Text>
                              <Text style={sub}>{s.use}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    ))}
                  </>
                )}
                <Action name="Fertig" active act={() => show(false)} />
              </View>
            ) : empty ? (
              <View style={{ ...center, gap: 12, paddingBottom: 48 }}>
                <Text
                  style={{
                    ...ink,
                    fontSize: 22,
                    fontWeight: "700",
                    textAlign: "center",
                    letterSpacing: -0.6,
                  }}
                >
                  {code ? "Woran arbeiten wir?" : "Was soll ich erledigen?"}
                </Text>
                <Text style={{ ...sub, textAlign: "center", maxWidth: 290 }}>
                  {code
                    ? "Füge Code für einen Änderungsvorschlag ein. Kein Zugriff auf GitHub."
                    : "Aufgaben planen und ausarbeiten. Kein Browser- oder Gerätezugriff."}
                </Text>
              </View>
            ) : (
              turns.map((t, i) => (
                <View key={i}>
                  <Question text={t.task} />
                  <Answer text={t.reply} animate={false} />
                  <Action
                    name="Antwort kopieren"
                    act={async () => {
                      if (!current()) return;
                      try {
                        const ok = await NativeModules.AloTextPicker.copyMiraAnswer(t.reply);
                        if (current()) report(ok ? "Kopiert" : "Kopieren fehlgeschlagen.");
                      } catch {
                        if (current()) report("Kopieren fehlgeschlagen.");
                      }
                    }}
                  />
                </View>
              ))
            )}
          </ScrollView>
          <View style={{ padding: 12, gap: 6 }}>
            {!!notice && (
              <Text accessibilityLiveRegion="polite" style={sub}>
                {notice}
              </Text>
            )}
            {running && <Text style={sub}>Mira arbeitet …</Text>}
            {!!skills.length && (
              <Text style={sub}>
                {CODE_SKILLS.filter((s) => skills.includes(s.id))
                  .map((s) => s.name)
                  .join(" · ")}
              </Text>
            )}
            {confirm && (
              <View style={panel}>
                <Text style={ink}>Auftrag starten?</Text>
                <Text style={sub}>
                  {confirm.local !== null
                    ? "Dieser Auftrag wird auf deinem Gerät berechnet. Keine KI-Anfrage."
                    : "Dein Text, ausgewählte Skills und bisherige KI-Nachrichten dieses Fensters gehen an Google Gemini über Alo. Es können Kosten entstehen. Keine Zugangsdaten senden."}
                </Text>
                <View style={row}>
                  <Action name="Abbrechen" act={() => ask(null)} />
                  <Action active name="Starten" act={start} />
                </View>
              </View>
            )}
            <View style={{ ...row, backgroundColor: "#212121", borderRadius: 28, padding: 5 }}>
              <Action
                name="Mehr zum Auftrag"
                icon={Plus}
                disabled={running}
                act={() => {
                  ask(null);
                  show(!menu);
                }}
              />
              <TextInput
                multiline
                editable={!running}
                accessibilityLabel="Dein Auftrag"
                style={{ flex: 1, color: "#f8f8f8", fontSize: 16, maxHeight: 144 }}
                maxLength={6000}
                placeholderTextColor="#bcbcbc"
                placeholder={code ? "Was soll ich ändern?" : "Nenne mir ein Ziel …"}
                value={draft}
                onChangeText={change}
              />
              <Action
                name={running ? "Anhalten" : "Auftrag starten"}
                icon={running ? Square : Arrow}
                active
                disabled={!running && (!draft.trim() || !!confirm)}
                act={running ? stop : prepare}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
