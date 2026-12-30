import { useEffect, useState } from "react";
import { ListTodo, Play, ShoppingBasket, Square, Trophy, Undo2, WalletCards } from "lucide-react";
import { FocusModeCard } from "@/components/alo/FocusModeCard";
import { LineField } from "@/components/alo/AloLineField";
import { Standings } from "@/components/compete/Standings";
import { NumberField } from "@/components/tools/ToolKit";
import { useAloList } from "@/components/tools/use-alo-list";
import { readFlashcards, reviewFlashcard, type Flashcard } from "@/lib/alo-personal-tools";
import { listAlo, putAlo, readRecords } from "@/lib/alo-store";
import { readTaskChecklist } from "@/lib/alo-task-checklist";
import { openAloTool } from "@/lib/alo-tools";
import { feedbackTap } from "@/lib/feedback";
import { formatFocusRemaining } from "@/lib/focus-mode";
import { checkScope, ingredients, newItem, scoreboard, type Entry } from "@/lib/studio";
import type { Panel } from "./Studio";
import { DeleteButton, NewEntry } from "./StudioParts";

export function Daily(p: Panel) {
  return p.tool === "study" ? (
    <Study {...p} />
  ) : p.tool === "score" ? (
    <Scores {...p} />
  ) : (
    <Cook {...p} />
  );
}
function Study(p: Panel) {
  const [cards, show] = useState<Flashcard[]>([]),
    [answer, reveal] = useState(false),
    [task, choose] = useState(""),
    [start, begin] = useState<number>(),
    [ms, tick] = useState(0),
    [deck, pick] = useState("");
  const tasks = listAlo("task", p.owner).filter((t) => t.body.done !== true);
  const inDeck = cards.filter((c) => !deck || c.deck === deck);
  const current = inDeck[0];
  const running = start !== undefined;
  useEffect(() => {
    try {
      show(readFlashcards(p.owner, p.epoch));
    } catch {
      p.notice("Lernkarten nicht verfügbar.");
    }
  }, [p.owner, p.epoch, p.notice]);
  useEffect(() => {
    if (start === undefined) return;
    const id = setInterval(() => tick(performance.now() - start), 500);
    return () => clearInterval(id);
  }, [start]);
  function toggle() {
    if (start === undefined) {
      feedbackTap();
      tick(0);
      begin(performance.now());
      return;
    }
    const elapsed = performance.now() - start;
    void p.run(async () => {
      const chosen = tasks.find((t) => t.id === task)?.body.title ?? "Freies Lernen";
      await p.save(
        newItem(
          String(chosen).slice(0, 160),
          [
            deck || "Alle Karten",
            new Date().toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" }),
            formatFocusRemaining(elapsed),
          ].join(" · "),
        ),
      );
      begin(undefined);
      tick(0);
    }, "Lernzeit gespeichert.");
  }
  return (
    <>
      <div className="studio-timer" data-running={running || undefined}>
        <strong role="timer" aria-label="Lernzeit">
          {formatFocusRemaining(ms)}
        </strong>
        <button type="button" className="tool-main" disabled={p.busy} onClick={toggle}>
          {running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
          {running ? "Stopp und speichern" : "Lernblock starten"}
        </button>
      </div>
      <div className="tool-pair">
        <label className="tool-field">
          Aufgabe
          <select disabled={running} value={task} onChange={(e) => choose(e.target.value)}>
            <option value="">Freies Lernen</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {String(t.body.title)}
              </option>
            ))}
          </select>
        </label>
        <label className="tool-field">
          Stapel
          <select
            value={deck}
            disabled={running}
            onChange={(e) => {
              pick(e.target.value);
              reveal(false);
            }}
          >
            <option value="">Alle Karten</option>
            {[...new Set(cards.map((c) => c.deck))].map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
      </div>
      {current ? (
        <article className="studio-card" key={current.id + answer} aria-live="polite">
          <small className="studio-tag">
            {current.deck} · {inDeck.length} {inDeck.length === 1 ? "Karte" : "Karten"}
          </small>
          <h2>{current.front}</h2>
          {answer ? (
            <>
              <p>{current.back}</p>
              <div className="tool-actions">
                {(["again", "good", "easy"] as const).map((rating, i) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() =>
                      void p.run(() => {
                        feedbackTap();
                        reviewFlashcard(p.owner, p.epoch, current, rating);
                        const updated = readFlashcards(p.owner, p.epoch);
                        show([
                          ...updated.filter((c) => c.id !== current.id),
                          ...updated.filter((c) => c.id === current.id),
                        ]);
                        reveal(false);
                      })
                    }
                  >
                    {["Wiederholen", "Gut", "Leicht"][i]}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className="tool-main" onClick={() => reveal(true)}>
              Antwort zeigen
            </button>
          )}
        </article>
      ) : (
        <article className="studio-empty">
          <WalletCards aria-hidden="true" />
          <p>Noch keine Lernkarten.</p>
          <button type="button" onClick={() => openAloTool("cards")}>
            Aus einem Text erstellen
          </button>
        </article>
      )}
      <FocusModeCard />
      {p.rows.length > 0 && (
        <section>
          <h3>Bisher gelernt</h3>
          <ul className="tool-rows">
            {p.rows.map((r) => (
              <li key={r.id}>
                <span>
                  <strong>{r.title}</strong>
                  <small>{r.text}</small>
                </span>
                <DeleteButton disabled={p.busy} onClick={() => p.remove(r)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
function Cook(p: Panel) {
  const [name, set] = useState(""),
    [base, count] = useState(2),
    [raw, write] = useState(""),
    [method, describe] = useState(""),
    [open, setOpen] = useState(!p.rows.length);
  return (
    <>
      <NewEntry label="Neues Rezept" open={open} onOpen={setOpen}>
        <div className="tool-form">
          <label className="tool-field">
            Rezept
            <LineField
              maxLength={100}
              value={name}
              placeholder="Gebratener Reis"
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <NumberField label="Portionen" value={base} onChange={count} step={1} min={1} max={100} />
          <label className="tool-field">
            Zutaten, eine je Zeile
            <textarea
              rows={4}
              placeholder={"200 g Reis\n1 Paprika"}
              value={raw}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <label className="tool-field">
            Zubereitung
            <textarea rows={3} value={method} onChange={(e) => describe(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!name.trim() || !raw.trim() || p.busy}
            className="tool-main"
            onClick={() =>
              void p.run(async () => {
                ingredients(raw, base, base);
                await p.save(newItem(name.trim(), JSON.stringify({ raw, base, method })));
                set("");
                write("");
                describe("");
                setOpen(false);
              }, "Rezept gespeichert.")
            }
          >
            Rezept speichern
          </button>
        </div>
      </NewEntry>
      {p.rows.map((row) => (
        <Recipe key={row.id} row={row} p={p} />
      ))}
      <p className="tool-note">Nur auf diesem Gerät gespeichert.</p>
    </>
  );
}
function Unreadable({ row }: { row: Entry }) {
  return <p role="alert">Eintrag „{row.title}“ nicht lesbar. Original bleibt gespeichert.</p>;
}
function Recipe({ p, row }: { p: Panel; row: Entry }) {
  try {
    const data = JSON.parse(row.text);
    if (
      !Number.isInteger(data.base) ||
      data.base < 1 ||
      typeof data.raw !== "string" ||
      typeof data.method !== "string"
    )
      throw Error();
  } catch {
    return <Unreadable row={row} />;
  }
  return <ValidRecipe row={row} p={p} />;
}
function ValidRecipe({ p, row }: { p: Panel; row: Entry }) {
  const recipe = JSON.parse(row.text) as { base: number; raw: string; method: string };
  const [target, set] = useState(recipe.base);
  const shopping = useAloList("shopping", p.owner);
  const items = ingredients(recipe.raw, recipe.base, target);
  const known = new Set(shopping.rows.filter((r) => !r.done).map((r) => r.name.toLowerCase()));
  const missing = items.filter((item) => !known.has(item.slice(0, 80).toLowerCase()));
  return (
    <article>
      <header>
        <h2>{row.title}</h2>
        <DeleteButton disabled={p.busy} onClick={() => p.remove(row)} />
      </header>
      <NumberField
        label="Gewünschte Portionen"
        value={target}
        onChange={(next) => set(Math.round(next))}
        step={1}
        min={1}
        max={100}
      />
      <ul className="studio-items">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      {recipe.method && <p>{recipe.method}</p>}
      {shopping.error && <p role="alert">{shopping.error}</p>}
      <div className="tool-actions">
        <button
          type="button"
          className="tool-main"
          disabled={!missing.length || p.busy}
          onClick={() =>
            void p.run(() => {
              if (
                !shopping.add(...missing.map((item) => ({ name: item.slice(0, 80), done: false })))
              )
                throw Error("Die Einkaufsliste konnte nicht gespeichert werden.");
            }, "Steht auf deiner Einkaufsliste.")
          }
        >
          <ShoppingBasket aria-hidden="true" />
          {missing.length ? "Auf die Einkaufsliste" : "Steht auf der Einkaufsliste"}
        </button>
        <button
          type="button"
          aria-label="Als Aufgabe übernehmen"
          disabled={p.busy}
          onClick={() =>
            void p.run(() => {
              checkScope(p);
              const id = "shopping:" + row.id + ":" + target;
              if (readRecords(p.owner).some((r) => r.id === id && !r.deleted))
                throw Error("Einkauf ist bereits in deinen Aufgaben.");
              const taskChecklist = {
                steps: items.map((title) => ({ id: crypto.randomUUID(), title, done: false })),
                nextId: null,
              };
              if (!readTaskChecklist({ taskChecklist })) throw Error("Zutaten prüfen.");
              if (
                !confirm(
                  "Einkauf in deine Alo-Aufgaben übernehmen? Dort gelten deine Sync-Einstellungen.",
                )
              )
                return;
              checkScope(p);
              putAlo(
                "task",
                {
                  title: "Einkauf · " + row.title + " (" + target + ")",
                  done: false,
                  taskChecklist,
                },
                id,
                p.owner,
              );
              p.notice("Einkauf in Aufgaben gespeichert.");
            })
          }
        >
          <ListTodo aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
function Scores(p: Panel) {
  const [raw, set] = useState(""),
    [open, setOpen] = useState(!p.rows.length);
  const names = raw
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  return (
    <>
      <NewEntry label="Neue Partie" open={open} onOpen={setOpen}>
        <div className="tool-form">
          <label className="tool-field">
            Wer spielt mit? Eine Person je Zeile
            <textarea
              rows={3}
              value={raw}
              placeholder={"Ada\nBea"}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="tool-main"
            disabled={p.busy || names.length < 2}
            onClick={() =>
              void p.run(async () => {
                scoreboard(names, []);
                await p.save(
                  newItem(
                    "Spielabend · " +
                      new Date().toLocaleString("de-DE", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    JSON.stringify({ names, rounds: [] }),
                  ),
                );
                set("");
                setOpen(false);
              })
            }
          >
            <Trophy aria-hidden="true" /> Partie starten
          </button>
        </div>
      </NewEntry>
      {p.rows.map((row) => (
        <Match key={row.id} p={p} row={row} />
      ))}
      <p className="tool-note">Nur auf diesem Gerät. Zählt nicht für XP oder Ranglisten.</p>
    </>
  );
}
function Match({ row, p }: { row: Entry; p: Panel }) {
  try {
    const data = JSON.parse(row.text);
    scoreboard(data.names, data.rounds);
  } catch {
    return <Unreadable row={row} />;
  }
  return <ValidMatch row={row} p={p} />;
}
function ValidMatch({ row, p }: { row: Entry; p: Panel }) {
  const { names, rounds } = JSON.parse(row.text) as { names: string[]; rounds: number[][] };
  const [points, change] = useState<string[]>(names.map(() => ""));
  const people = scoreboard(names, rounds).map(({ name, total }) => ({
    id: name,
    name,
    value: rounds.length ? total : null,
  }));
  return (
    <article>
      <header>
        <h2>{row.title}</h2>
        <DeleteButton disabled={p.busy} onClick={() => p.remove(row)} />
      </header>
      <Standings people={people} unit={["Punkt", "Punkte"]} />
      <h3>Runde {rounds.length + 1}</h3>
      <div className="studio-fields">
        {names.map((name, i) => (
          <label className="tool-field" key={name}>
            {name}
            <input
              type="number"
              value={points[i]}
              onChange={(e) => change(points.map((v, j) => (i === j ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>
      <div className="tool-actions">
        <button
          type="button"
          className="tool-main"
          disabled={p.busy || points.some((n) => !n.trim())}
          onClick={() =>
            void p.run(async () => {
              const next = [...rounds, points.map(Number)];
              scoreboard(names, next);
              await p.save({ ...row, text: JSON.stringify({ names, rounds: next }) });
              change(names.map(() => ""));
              feedbackTap();
            })
          }
        >
          Runde werten
        </button>
        {rounds.length > 0 && (
          <button
            type="button"
            aria-label="Letzte Runde zurücknehmen"
            disabled={p.busy}
            onClick={() =>
              p.rewrite(
                row,
                JSON.stringify({ names, rounds: rounds.slice(0, -1) }),
                "Runde " + rounds.length + " zurückgenommen",
              )
            }
          >
            <Undo2 aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  );
}
