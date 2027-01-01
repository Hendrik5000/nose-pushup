import React, { useState, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { randomUUID } from "expo-crypto";
import { Text, TextInput, View, Pressable } from "./Theme";
import { ToolButton } from "./NativeToolPanels";
import { dayNow, useDaily } from "./NativeDailyToolPanels";
import { gradeAverage, neededGrade, parseGrade, parseCards } from "./school-tools";
import { cardKey } from "./native-daily-tools";
import { RACES, RACE_PARTS, raceClock, raceParts, raceSplits, raceSums } from "./race";
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const label = { fontSize: 15, fontWeight: "600", color: "#fafafa" };
const sub = { fontSize: 13, lineHeight: 19, color: "#bbb" };
const field = {
  minHeight: 48,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: "#ffffff24",
  paddingHorizontal: 14,
  color: "#fafafa",
  fontSize: 16,
};
const fmt = (v) => v.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const weights = [
  [1, "Einfach"],
  [2, "Doppelt"],
  [0.5, "Halb"],
];
function Status({ model }) {
  return (
    <>
      {!model.ready && !model.error && <Text style={sub}>Gerätedaten werden geladen …</Text>}
      {!!model.error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {model.error}
        </Text>
      )}
      <Text style={sub}>Kontogebunden auf diesem Gerät. Die Web-Synchronisierung fehlt noch.</Text>
    </>
  );
}
function Choice({ items, value, onChange, tone, disabled }) {
  return (
    <View style={{ ...row, flexWrap: "wrap" }}>
      {items.map(([id, text]) => (
        <ToolButton
          key={id}
          label={text}
          selected={value === id}
          onPress={() => onChange(id)}
          disabled={disabled}
          tone={tone}
        />
      ))}
    </View>
  );
}
export function GradesPanel({ tone, uid, current }) {
  const model = useDaily("grades", uid, current),
    [system, setSystem] = useState("grades"),
    [subject, setSubject] = useState(""),
    [typed, setTyped] = useState(""),
    [weight, setWeight] = useState(1),
    [goal, setGoal] = useState(""),
    [chosen, choose] = useState(null),
    [undo, setUndo] = useState(null);
  const scoring = model.rows[0]?.system ?? system,
    active = chosen && model.rows.some((r) => r.subject === chosen) ? chosen : null,
    rows = model.rows.filter((r) => r.subject === active),
    subjects = [...new Set(model.rows.map((r) => r.subject))].sort((a, b) =>
      a.localeCompare(b, "de"),
    ),
    means = subjects.map((s) => gradeAverage(model.rows.filter((r) => r.subject === s))),
    whole = means.length ? means.reduce((a, b) => a + b, 0) / means.length : null,
    average = active ? gradeAverage(rows) : whole,
    value = parseGrade(typed, scoring),
    unit = scoring === "points" ? "Punkte" : "Note",
    disabled = !model.ready || model.busy;
  const target =
      goal.trim() && /^\d{1,2}(?:[.,]\d{1,2})?$/.test(goal.trim())
        ? Number(goal.replace(",", "."))
        : null,
    needed =
      active &&
      target !== null &&
      target >= (scoring === "points" ? 0 : 1) &&
      target <= (scoring === "points" ? 15 : 6)
        ? neededGrade(rows, target, weight, scoring)
        : null;
  function add() {
    const name = (active ?? subject).trim();
    if (!current() || !name || value === null || disabled) return;
    const id = randomUUID();
    void model.change(
      (prior) => {
        if (prior.length && prior[0].system !== scoring) throw Error("Bewertung wurde geändert.");
        return [
          ...prior,
          {
            id,
            subject:
              prior.find((r) => r.subject.toLocaleLowerCase("de") === name.toLocaleLowerCase("de"))
                ?.subject ?? name,
            value,
            weight,
            system: scoring,
            date: dayNow(),
          },
        ];
      },
      () => setTyped(""),
    );
  }
  return (
    <View style={{ gap: 14 }}>
      {active ? (
        <ToolButton
          label="‹ Alle Fächer"
          tone={tone}
          onPress={() => {
            choose(null);
            setGoal("");
          }}
        />
      ) : (
        !model.rows.length && (
          <>
            <Text style={label}>Bewertung</Text>
            <Choice
              items={[
                ["grades", "Noten 1 bis 6"],
                ["points", "Punkte 0 bis 15"],
              ]}
              value={scoring}
              onChange={setSystem}
              tone={tone}
              disabled={disabled}
            />
          </>
        )
      )}
      {average !== null && (
        <View
          originalColors
          style={{ borderRadius: 24, backgroundColor: tone.soft, padding: 18, gap: 6 }}
        >
          <Text
            originalColors
            style={{
              color: tone.ink,
              fontSize: 38,
              fontWeight: "700",
              fontVariant: ["tabular-nums"],
            }}
          >
            {fmt(average)}
          </Text>
          <Text style={sub}>
            {active ? `Durchschnitt in ${active}` : "Durchschnitt aller Fächer"}
          </Text>
        </View>
      )}
      {!active &&
        subjects.map((s, i) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={`${s}, Durchschnitt ${fmt(means[i])}`}
            onPress={() => {
              choose(s);
              setGoal("");
            }}
            style={{
              ...row,
              minHeight: 52,
              borderRadius: 14,
              padding: 10,
              backgroundColor: "#202020",
            }}
          >
            <Text style={{ ...label, flex: 1 }}>{s}</Text>
            <Text style={label}>{fmt(means[i])}</Text>
            <Text style={sub}>›</Text>
          </Pressable>
        ))}
      {active &&
        rows.map((entry) => (
          <View key={entry.id} style={{ ...row, minHeight: 48 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={label}>
                {unit} {fmt(entry.value)}
              </Text>
              <Text style={sub}>
                {entry.date.slice(8, 10)}.{entry.date.slice(5, 7)}.{entry.date.slice(0, 4)} ·{" "}
                {weights.find(([n]) => n === entry.weight)?.[1]}
              </Text>
            </View>
            <ToolButton
              label="×"
              accessibilityLabel={`${unit} ${fmt(entry.value)} entfernen`}
              tone={tone}
              disabled={disabled}
              onPress={() =>
                model.change(
                  (prior) => prior.filter((r) => r.id !== entry.id),
                  () => setUndo(entry),
                )
              }
            />
          </View>
        ))}
      {!!undo && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={disabled}
          onPress={() =>
            model.change(
              (prior) => (prior.some((r) => r.id === undo.id) ? prior : [...prior, undo]),
              () => setUndo(null),
            )
          }
        />
      )}
      {!active && (
        <>
          <Text style={label}>Fach</Text>
          <TextInput
            accessibilityLabel="Fach"
            value={subject}
            onChangeText={setSubject}
            editable={!disabled}
            maxLength={60}
            placeholder="Mathe"
            placeholderTextColor="#999"
            style={field}
          />
        </>
      )}
      <Text style={label}>{unit}</Text>
      <TextInput
        accessibilityLabel={unit}
        value={typed}
        onChangeText={setTyped}
        editable={!disabled}
        keyboardType={scoring === "points" ? "number-pad" : "default"}
        maxLength={5}
        placeholder={scoring === "points" ? "11" : "2+"}
        placeholderTextColor="#999"
        style={field}
      />
      {!!typed && value === null && (
        <Text style={sub}>
          Bitte eine gültige {unit === "Note" ? "Note" : "Punktzahl"} eingeben.
        </Text>
      )}
      <Text style={label}>Gewicht</Text>
      <Choice items={weights} value={weight} onChange={setWeight} tone={tone} disabled={disabled} />
      <ToolButton
        label={unit + " eintragen"}
        main
        tone={tone}
        disabled={disabled || value === null || !(active ?? subject).trim()}
        onPress={add}
      />
      {!!active && (
        <>
          <Text accessibilityRole="header" style={label}>
            Welche Note brauche ich noch?
          </Text>
          <TextInput
            accessibilityLabel="Gewünschter Durchschnitt"
            value={goal}
            onChangeText={setGoal}
            maxLength={5}
            keyboardType="decimal-pad"
            placeholder={scoring === "points" ? "10" : "2,0"}
            placeholderTextColor="#999"
            style={field}
          />
          {!!needed && (
            <Text accessibilityLiveRegion="polite" style={sub}>
              {needed.state === "impossible"
                ? "Mit der nächsten Note allein geht das nicht mehr."
                : needed.state === "safe"
                  ? "Das hast du sicher, egal was kommt."
                  : scoring === "points"
                    ? `Du brauchst mindestens ${Math.ceil(needed.value)} Punkte.`
                    : `Du brauchst eine ${fmt(Math.floor(needed.value * 100) / 100)} oder besser.`}
            </Text>
          )}
        </>
      )}
      <Status model={model} />
      <Text style={sub}>Maximal 50 Einträge. Stundenplan-Vorschläge fehlen noch.</Text>
    </View>
  );
}
export function CardsPanel({ tone, uid, current }) {
  const model = useDaily("cards", uid, current),
    [text, setText] = useState(""),
    [deck, setDeck] = useState(""),
    [selection, pick] = useState(""),
    [index, setIndex] = useState(0),
    [shown, reveal] = useState(false),
    [receipt, report] = useState(""),
    [undo, setUndo] = useState(null);
  const { cards, skipped } = parseCards(text),
    decks = [...new Set(model.rows.map((r) => r.deck))],
    available = model.rows.filter((c) => !selection || c.deck === selection),
    card = available[index % Math.max(1, available.length)],
    disabled = !model.ready || model.busy;
  function save() {
    const name = deck.trim() || "Allgemein";
    if (!cards.length || !current()) return;
    void model.change(
      (prior) => {
        const next = [...prior];
        const keys = new Set(prior.map(cardKey));
        for (const c of cards) {
          const item = { deck: name, front: c.front, back: c.back };
          if (!keys.has(cardKey(item))) {
            next.push(item);
            keys.add(cardKey(item));
          }
        }
        return next;
      },
      () => {
        report("Karten gespeichert.");
        setText("");
      },
    );
  }
  return (
    <View style={{ gap: 14 }}>
      <Text style={label}>Deine Notizen, je Zeile eine Karte</Text>
      <TextInput
        accessibilityLabel="Notizen je Zeile"
        value={text}
        onChangeText={(v) => {
          setText(v);
          report("");
        }}
        editable={!disabled}
        multiline
        maxLength={10000}
        placeholder={"Photosynthese: Pflanzen machen aus Licht Zucker\nHauptstadt von Peru = Lima"}
        placeholderTextColor="#999"
        style={{ ...field, minHeight: 150, textAlignVertical: "top", paddingVertical: 12 }}
      />
      {!!cards.length && (
        <>
          <Text style={label}>Vorschau · {cards.length} Karten</Text>
          {cards.slice(0, 6).map((c, i) => (
            <View
              key={i}
              originalColors
              style={{ backgroundColor: tone.soft, padding: 14, borderRadius: 20, gap: 8 }}
            >
              <Text style={label}>{c.front}</Text>
              <Text style={sub}>{c.back}</Text>
            </View>
          ))}
          <Text style={label}>Stapel</Text>
          <TextInput
            accessibilityLabel="Stapel"
            value={deck}
            onChangeText={setDeck}
            editable={!disabled}
            maxLength={80}
            placeholder="Allgemein"
            placeholderTextColor="#999"
            style={field}
          />
          <ToolButton
            label="Karten speichern"
            tone={tone}
            main
            disabled={disabled}
            onPress={save}
          />
        </>
      )}
      {!!skipped && (
        <Text style={sub}>
          {skipped} {skipped === 1 ? "Zeile" : "Zeilen"} nicht erkannt. Verwende „Begriff:
          Erklärung“.
        </Text>
      )}
      {!!receipt && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {receipt}
        </Text>
      )}
      {!!model.rows.length && (
        <>
          <Text accessibilityRole="header" style={label}>
            Gespeicherte Lernkarten
          </Text>
          <Choice
            items={[["", "Alle Karten"], ...decks.map((d) => [d, d])]}
            tone={tone}
            value={selection}
            onChange={(d) => {
              pick(d);
              setIndex(0);
              reveal(false);
            }}
            disabled={disabled}
          />
          {card && (
            <View
              originalColors
              style={{ backgroundColor: tone.soft, borderRadius: 20, padding: 16, gap: 12 }}
            >
              <Text style={sub}>
                {card.deck} · {available.length} Karten
              </Text>
              <Text style={{ ...label, fontSize: 20 }}>{card.front}</Text>
              {shown && <Text style={{ ...label, fontWeight: "400" }}>{card.back}</Text>}
              <ToolButton
                label={shown ? "Antwort verbergen" : "Antwort zeigen"}
                tone={tone}
                onPress={() => reveal(!shown)}
              />
              <View style={{ ...row, flexWrap: "wrap" }}>
                <ToolButton
                  label="Nächste Karte"
                  tone={tone}
                  onPress={() => {
                    reveal(false);
                    setIndex(index + 1);
                  }}
                />
                <ToolButton
                  label="Karte entfernen"
                  tone={tone}
                  disabled={disabled}
                  onPress={() =>
                    model.change(
                      (prior) => prior.filter((r) => cardKey(r) !== cardKey(card)),
                      () => {
                        setUndo(card);
                        reveal(false);
                        setIndex(0);
                        pick("");
                      },
                    )
                  }
                />
              </View>
            </View>
          )}
        </>
      )}
      {!!undo && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={disabled}
          onPress={() =>
            model.change(
              (prior) =>
                prior.some((r) => cardKey(r) === cardKey(undo)) ? prior : [...prior, undo],
              () => setUndo(null),
            )
          }
        />
      )}
      <Status model={model} />
      <Text style={sub}>
        Bis zu 25 Karten, insgesamt begrenzte Textgröße. Kein Foto-Import, keine KI-Aufrufe oder
        automatische Lernintervalle.
      </Text>
    </View>
  );
}

export function RacePanel({ tone, uid, current }) {
  const model = useDaily("race", uid, current),
    [kind, setKind] = useState("home"),
    [run, setRun] = useState(null),
    [now, tick] = useState(Date.now),
    [confirm, cancel] = useState(false),
    [receipt, report] = useState(""),
    [undo, setUndo] = useState(null),
    [error, setError] = useState("");
  const activeRun = useRef(null);
  function update(value) {
    activeRun.current = value;
    setRun(value);
  }
  const complete = !!run && run.marks.length === RACE_PARTS,
    running = !!run && !complete;
  useEffect(() => {
    if (!running) return;
    const expected = run.id;
    const refresh = () => {
      if (current() && activeRun.current?.id === expected) tick(Date.now());
    };
    const timer = setInterval(refresh, 250);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [running, run?.id]);
  function begin() {
    if (!current() || activeRun.current || !model.ready || model.busy || model.rows.length >= 15)
      return;
    const startedAt = Date.now();
    tick(startedAt);
    update({ id: randomUUID(), kind, startedAt, marks: [] });
    cancel(false);
    setError("");
    report("");
  }
  function mark() {
    if (!current() || activeRun.current !== run || !running) return;
    const time = Date.now() - run.startedAt,
      previous = run.marks.at(-1) ?? 0;
    if (!Number.isSafeInteger(time) || time <= previous || time > 86400000) {
      setError("Zeit ungültig. Nach einer Uhrzeitänderung neu starten.");
      return;
    }
    tick(Date.now());
    update({ ...run, marks: [...run.marks, time] });
    setError("");
  }
  function save() {
    if (!complete || model.busy || !current() || activeRun.current !== run) return;
    const row = { id: run.id, kind: run.kind, date: dayNow(), marks: run.marks };
    void model.change(
      (rows) => (rows.some((r) => r.id === row.id) ? rows : [...rows, row]),
      () => {
        update(null);
        setKind(row.kind);
        report("Zeit gespeichert.");
        cancel(false);
      },
    );
  }
  const parts = run ? raceParts(run.kind) : [],
    at = run?.marks.length ?? 0,
    elapsed = run ? Math.max(0, now - run.startedAt) : 0,
    sums = complete ? raceSums(run.marks) : null;
  return (
    <View style={{ gap: 14 }}>
      {!run ? (
        <>
          <Text style={label}>Art</Text>
          <Choice
            items={Object.entries(RACES).map(([id, r]) => [id, r.label])}
            value={kind}
            onChange={setKind}
            tone={tone}
            disabled={!model.ready || model.busy}
          />
          <Text style={sub}>
            Achtmal {RACES[kind].run}, danach jeweils eine andere Station. Ein Tipp beendet einen
            Abschnitt.
          </Text>
          <View style={{ gap: 8 }}>
            {RACES[kind].stations.map((station, i) => (
              <Text key={station} style={label}>
                {i + 1}. {station}
              </Text>
            ))}
          </View>
          {model.rows.length >= 15 && (
            <Text style={sub}>Maximal 15 Zeiten. Entferne zuerst eine alte Zeit.</Text>
          )}
          <ToolButton
            label="Starten"
            tone={tone}
            main
            disabled={!model.ready || model.busy || model.rows.length >= 15}
            onPress={begin}
          />
        </>
      ) : (
        <>
          <View
            originalColors
            style={{ borderRadius: 24, backgroundColor: tone.soft, padding: 18, gap: 6 }}
          >
            <Text
              originalColors
              style={{
                color: tone.ink,
                fontSize: 42,
                fontWeight: "700",
                fontVariant: ["tabular-nums"],
              }}
            >
              {raceClock(complete ? run.marks.at(-1) : Math.min(86400000, elapsed))}
            </Text>
            <Text style={sub}>
              {complete
                ? "Gesamtzeit"
                : `Dieser Abschnitt ${raceClock(Math.max(0, Math.min(86400000, elapsed) - (run.marks.at(-1) ?? 0)))}`}
            </Text>
          </View>
          {running ? (
            <>
              <Text style={sub}>
                Abschnitt {at + 1} von {RACE_PARTS}
              </Text>
              <Text accessibilityRole="header" style={{ ...label, fontSize: 20 }}>
                {parts[at]}
              </Text>
              <Text style={sub}>
                {parts[at + 1] ? `Danach: ${parts[at + 1]}` : "Der letzte Abschnitt"}
              </Text>
              <ToolButton
                label={at === RACE_PARTS - 1 ? "Ziel erreicht" : "Abschnitt beendet"}
                tone={tone}
                main
                onPress={mark}
              />
            </>
          ) : (
            <>
              <Text style={label}>
                Fertig · Laufen {raceClock(sums.run)} · Stationen {raceClock(sums.station)}
              </Text>
              <ToolButton
                label="Zeit speichern"
                tone={tone}
                main
                disabled={model.busy}
                onPress={save}
              />
            </>
          )}
          <ToolButton
            label={confirm ? "Abbrechen bestätigen" : "Abbrechen"}
            tone={tone}
            disabled={model.busy}
            onPress={() => {
              if (!current()) return;
              if (confirm) {
                update(null);
                cancel(false);
                setError("");
              } else cancel(true);
            }}
          />
          {confirm && (
            <ToolButton
              label="Weiter behalten"
              tone={tone}
              disabled={model.busy}
              onPress={() => cancel(false)}
            />
          )}
          <View style={{ gap: 6 }}>
            {raceSplits(run.marks).map((value, i) => (
              <Text key={i} style={sub}>
                {i + 1}. {parts[i]} · {raceClock(value)}
              </Text>
            ))}
          </View>
        </>
      )}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {error}
        </Text>
      )}
      {!!receipt && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {receipt}
        </Text>
      )}
      {!run && !!model.rows.length && (
        <>
          <Text accessibilityRole="header" style={label}>
            Deine Zeiten
          </Text>
          {[...model.rows].reverse().map((entry) => {
            const sums = raceSums(entry.marks);
            return (
              <View key={entry.id} style={row}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={label}>
                    {raceClock(entry.marks.at(-1))} · {RACES[entry.kind].label}
                  </Text>
                  <Text style={sub}>
                    {entry.date} · Laufen {raceClock(sums.run)} · Stationen{" "}
                    {raceClock(sums.station)}
                  </Text>
                </View>
                <ToolButton
                  label="×"
                  accessibilityLabel={`Zeit ${entry.date} entfernen`}
                  tone={tone}
                  disabled={model.busy}
                  onPress={() =>
                    model.change(
                      (rows) => rows.filter((r) => r.id !== entry.id),
                      () => setUndo(entry),
                    )
                  }
                />
              </View>
            );
          })}
        </>
      )}
      {!!undo && !run && (
        <ToolButton
          label="Rückgängig"
          tone={tone}
          disabled={model.busy}
          onPress={() =>
            model.change(
              (rows) => (rows.some((r) => r.id === undo.id) ? rows : [...rows, undo]),
              () => setUndo(null),
            )
          }
        />
      )}
      <Status model={model} />
      <Text style={sub}>
        Laufende Zeit wird beim Schließen verworfen. Keine XP, keine Wettbewerbszeit und keine
        automatische Mira-Auswertung. Wärm dich vorher auf, passe Belastung und Strecke an dein
        Level an.
      </Text>
    </View>
  );
}
