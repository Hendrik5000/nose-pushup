import { useEffect, useState } from "react";
import type { Panel } from "./Studio";
import { checkScope, ingredients, newItem, scoreboard, type Entry } from "@/lib/studio";
import { listAlo, putAlo, readRecords } from "@/lib/alo-store";
import { readFlashcards, reviewFlashcard, type Flashcard } from "@/lib/alo-personal-tools";
import { FocusModeCard } from "@/components/alo/FocusModeCard";
import { formatFocusRemaining } from "@/lib/focus-mode";
import { readTaskChecklist } from "@/lib/alo-task-checklist";

export function Daily(p: Panel) {
  return p.tool === "study" ? (
    <Study {...p} />
  ) : p.tool === "score" ? (
    <Scores {...p} />
  ) : (
    <Cook {...p} />
  );
}
function Remove({ p, row }: { p: Panel; row: Entry }) {
  return (
    <button
      disabled={p.busy}
      onClick={() => {
        if (confirm("„" + row.title + "“ löschen?")) void p.run(() => p.save(row, true));
      }}
    >
      Löschen
    </button>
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
  const current = cards.find((c) => !deck || c.deck === deck);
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
  return (
    <>
      <p>
        Wähle deine bestehenden Lernkarten und eine Aufgabe. Gemessen wird die Zeit zwischen Start
        und Stopp, unabhängig vom optionalen Fokus-Timer.
      </p>
      <label>
        Aufgabe
        <select
          disabled={start !== undefined}
          value={task}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Freies Lernen</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {String(t.body.title)}
            </option>
          ))}
        </select>
      </label>
      <label>
        Stapel
        <select
          value={deck}
          disabled={start !== undefined}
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
      <button
        className="primary"
        disabled={p.busy}
        onClick={() => {
          if (start === undefined) {
            tick(0);
            begin(performance.now());
            return;
          }
          const elapsed = performance.now() - start;
          void p.run(async () => {
            await p.save(
              newItem(
                String(tasks.find((t) => t.id === task)?.body.title ?? "Freies Lernen").slice(
                  0,
                  160,
                ),
                [
                  deck || "Alle Karten",
                  new Date().toLocaleString("de-DE"),
                  formatFocusRemaining(elapsed),
                ].join(" · "),
              ),
            );
            begin(undefined);
            tick(0);
          }, "Lernzeit gespeichert.");
        }}
      >
        {start === undefined
          ? "Lernblock starten"
          : "Stopp und speichern · " + formatFocusRemaining(ms)}
      </button>
      {current ? (
        <article>
          <h2>{current.front}</h2>
          {answer ? (
            <>
              <p>{current.back}</p>
              <div className="actions">
                {(["again", "good", "easy"] as const).map((rating, i) => (
                  <button
                    key={rating}
                    onClick={() =>
                      void p.run(() => {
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
            <button onClick={() => reveal(true)}>Antwort zeigen</button>
          )}
        </article>
      ) : (
        <p>Lege unter Lernkarten einen Stapel an.</p>
      )}
      <FocusModeCard />
      {p.rows.map((r) => (
        <article key={r.id}>
          <h2>{r.title}</h2>
          <p>{r.text}</p>
          <Remove p={p} row={r} />
        </article>
      ))}
    </>
  );
}
function Cook(p: Panel) {
  const [name, set] = useState(""),
    [base, count] = useState("2"),
    [raw, write] = useState(""),
    [method, describe] = useState("");
  return (
    <>
      <label>
        Rezept
        <input maxLength={100} value={name} onChange={(e) => set(e.target.value)} />
      </label>
      <label>
        Portionen
        <input
          type="number"
          min={1}
          max={100}
          value={base}
          onChange={(e) => count(e.target.value)}
        />
      </label>
      <label>
        Zutaten · eine je Zeile
        <textarea
          placeholder={"200 g Reis\n1 Paprika"}
          value={raw}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <label>
        Zubereitung
        <textarea value={method} onChange={(e) => describe(e.target.value)} />
      </label>
      <button
        disabled={!name.trim() || p.busy}
        className="primary"
        onClick={() =>
          void p.run(async () => {
            ingredients(raw, +base, +base);
            await p.save(newItem(name, JSON.stringify({ raw, base: +base, method })));
            set("");
            write("");
            describe("");
          })
        }
      >
        Rezept speichern
      </button>
      {p.rows.map((row) => (
        <Recipe key={row.id} row={row} p={p} />
      ))}
    </>
  );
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
    return <p role="alert">Eintrag „{row.title}“ nicht lesbar. Original bleibt gespeichert.</p>;
  }
  return <ValidRecipe row={row} p={p} />;
}
function ValidRecipe({ p, row }: { p: Panel; row: Entry }) {
  const recipe = JSON.parse(row.text) as { base: number; raw: string; method: string };
  const [target, set] = useState(String(recipe.base));
  const valid = Number.isInteger(+target) && +target > 0 && +target <= 100;
  const items = valid ? ingredients(recipe.raw, recipe.base, +target) : [];
  return (
    <article>
      <h2>{row.title}</h2>
      <label>
        Gewünschte Portionen
        <input
          type="number"
          min={1}
          max={100}
          value={target}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
      <p>{recipe.method}</p>
      <button
        disabled={!valid || p.busy}
        onClick={() =>
          void p.run(() => {
            checkScope(p);
            const id = "shopping:" + row.id + ":" + Number(target);
            if (readRecords(p.owner).some((r) => r.id === id && !r.deleted))
              throw Error("Einkaufsliste ist bereits in deinen Aufgaben.");
            const taskChecklist = {
              steps: items.map((title) => ({ id: crypto.randomUUID(), title, done: false })),
              nextId: null,
            };
            if (!readTaskChecklist({ taskChecklist })) throw Error("Zutaten prüfen.");
            if (
              !confirm(
                "Einkaufsliste in deine Alo-Aufgaben übernehmen? Dort gelten deine Sync-Einstellungen.",
              )
            )
              return;
            checkScope(p);
            putAlo(
              "task",
              { title: "Einkauf · " + row.title + " (" + target + ")", done: false, taskChecklist },
              id,
              p.owner,
            );
            p.notice("Einkaufsliste in Aufgaben gespeichert.");
          })
        }
      >
        Als Einkaufsliste übernehmen
      </button>
      <Remove row={row} p={p} />
    </article>
  );
}
function Scores(p: Panel) {
  const [raw, set] = useState("");
  return (
    <>
      <p>Nur auf diesem Gerät. Keine XP oder Wettbewerbswertung.</p>
      <label>
        Namen · eine Person je Zeile
        <textarea value={raw} onChange={(e) => set(e.target.value)} />
      </label>
      <button
        className="primary"
        disabled={p.busy}
        onClick={() =>
          void p.run(async () => {
            const names = raw
              .split("\n")
              .map((x) => x.trim())
              .filter(Boolean);
            scoreboard(names, []);
            await p.save(
              newItem(
                "Spielabend · " + new Date().toLocaleString("de-DE"),
                JSON.stringify({ names, rounds: [] }),
              ),
            );
            set("");
          })
        }
      >
        Neue Partie
      </button>
      {p.rows.map((row) => (
        <Match key={row.version} p={p} row={row} />
      ))}
    </>
  );
}
function Match({ row, p }: { row: Entry; p: Panel }) {
  try {
    const data = JSON.parse(row.text);
    scoreboard(data.names, data.rounds);
  } catch {
    return <p role="alert">Eintrag „{row.title}“ nicht lesbar. Original bleibt gespeichert.</p>;
  }
  return <ValidMatch row={row} p={p} />;
}
function ValidMatch({ row, p }: { row: Entry; p: Panel }) {
  const { names, rounds } = JSON.parse(row.text) as { names: string[]; rounds: number[][] };
  const [points, change] = useState<string[]>(names.map(() => ""));
  const save = (next: number[][]) =>
    void p.run(async () => {
      scoreboard(names, next);
      await p.save({ ...row, text: JSON.stringify({ names, rounds: next }) });
    });
  return (
    <article>
      <h2>{row.title}</h2>
      <ol>
        {scoreboard(names, rounds).map((r) => (
          <li key={r.name}>
            {r.name} · {r.total} Punkte
          </li>
        ))}
      </ol>
      <h3>Runde {rounds.length + 1}</h3>
      <div className="grid-fields">
        {names.map((name, i) => (
          <label key={name}>
            {name}
            <input
              type="number"
              value={points[i]}
              onChange={(e) => change(points.map((v, j) => (i === j ? e.target.value : v)))}
            />
          </label>
        ))}
      </div>
      <button
        disabled={p.busy || points.some((n) => !n.trim())}
        onClick={() => save([...rounds, points.map(Number)])}
      >
        Runde werten
      </button>
      {rounds.length > 0 && (
        <button
          disabled={p.busy}
          onClick={() => {
            if (confirm("Letzte Runde zurücknehmen?")) save(rounds.slice(0, -1));
          }}
        >
          Letzte Runde zurücknehmen
        </button>
      )}
      <Remove row={row} p={p} />
    </article>
  );
}
