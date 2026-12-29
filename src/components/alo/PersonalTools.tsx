import { useEffect, useState, useSyncExternalStore } from "react";
import { FieldLeft, LineField } from "@/components/alo/AloLineField";
import { getAloOwner, getAloOwnerEpoch, subscribeAloOwner } from "@/lib/alo-store";
import { calendarDate } from "@/lib/alo-calendar";
import {
  FINANCE_CATEGORIES,
  addFinance,
  deleteFinance,
  readFinance,
  financeSummary,
  financeCsv,
  parseEuroCents,
  addFlashcard,
  deleteFlashcard,
  dueFlashcards,
  readFlashcards,
  reviewFlashcard,
  type FinanceEntry,
  type FinanceCategory,
  type Flashcard,
} from "@/lib/alo-personal-tools";
const field = "mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm";
const primary = "min-h-11 rounded-xl bg-primary px-4 text-sm text-primary-foreground";
const neutral = "min-h-11 rounded-xl border border-border px-3 text-sm";
const euro = (cents: number) =>
  new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(cents / 100);

export function PersonalTools({ userId }: { userId: string }) {
  const epoch = useSyncExternalStore(subscribeAloOwner, getAloOwnerEpoch, getAloOwnerEpoch);
  const [tab, setTab] = useState<"finance" | "flashcards">("finance");
  if (getAloOwner() !== userId) return null;
  return (
    <section className="space-y-3">
      <p className="text-xs text-muted-foreground">
        Nur für dieses Konto auf diesem Gerät. Keine Bankanbindung oder KI-Übertragung.
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          className={tab === "finance" ? primary : neutral}
          aria-pressed={tab === "finance"}
          onClick={() => setTab("finance")}
        >
          Finanzen
        </button>
        <button
          type="button"
          className={tab === "flashcards" ? primary : neutral}
          aria-pressed={tab === "flashcards"}
          onClick={() => setTab("flashcards")}
        >
          Lernkarten
        </button>
      </div>
      {tab === "finance" ? (
        <FinancePanel key={userId + ":" + epoch} userId={userId} epoch={epoch} />
      ) : (
        <FlashcardsPanel key={userId + ":" + epoch} userId={userId} epoch={epoch} />
      )}
    </section>
  );
}
function useLocalRows<T>(
  read: (userId: string, epoch: number) => T[],
  userId: string,
  epoch: number,
) {
  const [rows, setRows] = useState<T[]>([]);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const refresh = () => {
      if (getAloOwner() !== userId || getAloOwnerEpoch() !== epoch) return;
      try {
        setRows(read(userId, epoch));
        setReady(true);
      } catch {
        setReady(false);
        setRows([]);
      }
    };
    refresh();
    window.addEventListener("alo-personal-tools-changed", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("alo-personal-tools-changed", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [read, userId, epoch]);
  return { rows, ready };
}
function FinancePanel({ userId, epoch }: { userId: string; epoch: number }) {
  const { rows, ready } = useLocalRows<FinanceEntry>(readFinance, userId, epoch);
  const [month, setMonth] = useState(calendarDate().slice(0, 7));
  const [date, setDate] = useState(calendarDate);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"income" | "expense">("expense");
  const [category, setCategory] = useState<FinanceCategory>("Sonstiges");
  const [status, setStatus] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  if (!ready) return <p role="status">Finanzdaten werden geladen oder sind nicht lesbar.</p>;
  const summary = financeSummary(rows, month);
  const exportRows = () => {
    try {
      const current = readFinance(userId, epoch);
      const csv = financeCsv(financeSummary(current, month).rows);
      const url = URL.createObjectURL(
        new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "alo-finanzen-" + month + ".csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setStatus("Export fehlgeschlagen.");
    }
  };
  return (
    <div className="alo-card space-y-3">
      <h3 className="font-semibold">Finanzübersicht</h3>
      <label className="block text-xs">
        Monat
        <input
          type="month"
          className={field}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        />
      </label>
      <dl className="grid grid-cols-2 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">Einnahmen</dt>
          <dd className="font-semibold">{euro(summary.income)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Ausgaben</dt>
          <dd className="font-semibold">{euro(summary.expense)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-xs text-muted-foreground">Differenz erfasster Einträge</dt>
          <dd className="text-xl font-semibold">{euro(summary.balance)}</dd>
        </div>
      </dl>
      {summary.categories.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-medium">Ausgaben nach Kategorie</h4>
          {summary.categories.map((row) => (
            <div key={row.category}>
              <div className="flex justify-between gap-2 text-xs">
                <span>{row.category}</span>
                <span>{euro(row.cents)}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-foreground/70"
                  style={{ width: (row.cents / summary.expense) * 100 + "%" }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
          Neuer Eintrag
        </summary>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const cents = parseEuroCents(amount);
              if (cents === null) throw Error();
              addFinance(userId, epoch, { title, date, direction, cents, category });
              setTitle("");
              setAmount("");
              setMonth(date.slice(0, 7));
              setStatus("Eintrag gespeichert.");
            } catch {
              setStatus("Bitte Betrag, Titel und Datum prüfen.");
            }
          }}
        >
          <label className="block text-xs">
            Bezeichnung
            <input
              required
              maxLength={100}
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="block text-xs">
            Datum
            <input
              required
              type="date"
              className={field}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label className="block text-xs">
            Art
            <select
              className={field}
              value={direction}
              onChange={(e) => setDirection(e.target.value as "income" | "expense")}
            >
              <option value="expense">Ausgabe</option>
              <option value="income">Einnahme</option>
            </select>
          </label>
          <label className="block text-xs">
            Betrag in EUR
            <input
              required
              inputMode="decimal"
              className={field}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="12,50"
            />
          </label>
          <label className="block text-xs">
            Kategorie
            <select
              className={field}
              value={category}
              onChange={(e) => setCategory(e.target.value as FinanceCategory)}
            >
              {FINANCE_CATEGORIES.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={primary}>
            Speichern
          </button>
        </form>
      </details>
      <div className="flex justify-between gap-2">
        <h4 className="content-center text-sm font-medium">Einträge · {summary.rows.length}</h4>
        <button type="button" onClick={exportRows} className={neutral}>
          CSV exportieren
        </button>
      </div>
      {!summary.rows.length && (
        <p className="text-xs text-muted-foreground">Keine erfassten Einträge in diesem Monat.</p>
      )}
      <ul className="divide-y divide-border">
        {summary.rows.map((row) => (
          <li key={row.id} className="space-y-1 py-2">
            <div className="flex justify-between gap-2 text-sm">
              <span className="min-w-0 break-words">
                {row.title}
                <small className="block text-muted-foreground">
                  {row.date} · {row.category}
                </small>
              </span>
              <span className="shrink-0">
                {row.direction === "expense" ? "−" : "+"}
                {euro(row.cents)}
              </span>
            </div>
            {deleteId === row.id ? (
              <div className="flex gap-2">
                <button
                  className="min-h-11 text-xs text-destructive"
                  onClick={() => {
                    try {
                      deleteFinance(userId, epoch, row.id);
                      setDeleteId(null);
                      setStatus("Entfernt.");
                    } catch {
                      setStatus("Nicht entfernt.");
                    }
                  }}
                >
                  Entfernen bestätigen
                </button>
                <button className="min-h-11 text-xs" onClick={() => setDeleteId(null)}>
                  Abbrechen
                </button>
              </div>
            ) : (
              <button
                className="min-h-11 text-xs text-muted-foreground"
                onClick={() => setDeleteId(row.id)}
              >
                Entfernen
              </button>
            )}
          </li>
        ))}
      </ul>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
function FlashcardsPanel({ userId, epoch }: { userId: string; epoch: number }) {
  const { rows, ready } = useLocalRows<Flashcard>(readFlashcards, userId, epoch);
  const [deck, setDeck] = useState("");
  const [newDeck, setNewDeck] = useState("Allgemein");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [revealedId, setRevealedId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [today, setToday] = useState(calendarDate);
  useEffect(() => {
    const refresh = () => setToday(calendarDate());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  if (!ready) return <p role="status">Lernkarten werden geladen oder sind nicht lesbar.</p>;
  const decks = [...new Set(rows.map((card) => card.deck))].sort();
  const due = dueFlashcards(rows, today, deck);
  const card = due[0];
  const reviewed = rows.filter((row) => row.reviews > 0).length;
  return (
    <div className="alo-card space-y-3">
      <h3 className="font-semibold">Lernkarten</h3>
      <p className="text-xs text-muted-foreground">
        {rows.length} Karten · {reviewed} bereits wiederholt · {due.length} jetzt fällig
      </p>
      <label className="block text-xs">
        Stapel
        <select
          className={field}
          value={deck}
          onChange={(e) => {
            setDeck(e.target.value);
            setRevealedId(null);
          }}
        >
          <option value="">Alle Stapel</option>
          {decks.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {card ? (
        <section
          className="space-y-3 rounded-2xl border border-border p-3"
          aria-label="Fällige Lernkarte"
        >
          <p className="text-xs text-muted-foreground">{card.deck}</p>
          <p className="break-words text-base font-semibold">{card.front}</p>
          {revealedId === card.id ? (
            <>
              <p className="break-words border-t border-border pt-3 text-sm">{card.back}</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["again", "Nochmal"],
                    ["good", "Gut"],
                    ["easy", "Leicht"],
                  ] as const
                ).map(([rating, label]) => (
                  <button
                    type="button"
                    key={rating}
                    className={neutral}
                    onClick={() => {
                      try {
                        reviewFlashcard(userId, epoch, card, rating, today);
                        setRevealedId(null);
                        setStatus("Wiederholung gespeichert.");
                      } catch {
                        setStatus("Karte wurde nicht bewertet.");
                      }
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className={primary} onClick={() => setRevealedId(card.id)}>
              Antwort zeigen
            </button>
          )}
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">Keine Karte in diesem Stapel fällig.</p>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
          Neue Lernkarte
        </summary>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              addFlashcard(userId, epoch, front, back, newDeck, today);
              setFront("");
              setBack("");
              setDeck(newDeck.trim());
              setStatus("Karte gespeichert.");
            } catch {
              setStatus("Bitte Vorderseite, Antwort und Stapel prüfen.");
            }
          }}
        >
          <label className="block text-xs">
            Stapel
            <input
              className={field}
              required
              maxLength={80}
              value={newDeck}
              onChange={(e) => setNewDeck(e.target.value)}
            />
          </label>
          <label className="block text-xs">
            Vorderseite
            <LineField
              className={field}
              required
              maxLength={300}
              value={front}
              onChange={(e) => setFront(e.target.value)}
            />
          </label>
          <FieldLeft value={front} max={300} />
          <label className="block text-xs">
            Antwort
            <LineField
              className={field}
              required
              maxLength={600}
              value={back}
              onChange={(e) => setBack(e.target.value)}
            />
          </label>
          <FieldLeft value={back} max={600} />
          <button type="submit" className={primary}>
            Karte speichern
          </button>
        </form>
      </details>
      <details>
        <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
          Alle Karten und Fortschritt
        </summary>
        <ul className="divide-y divide-border">
          {rows
            .filter((row) => !deck || row.deck === deck)
            .map((row) => (
              <li className="py-2" key={row.id}>
                <p className="break-words text-sm">{row.front}</p>
                <p className="text-xs text-muted-foreground">
                  {row.reviews} Wiederholungen · Nächste: {row.due}
                </p>
                {deleteId === row.id ? (
                  <div className="flex gap-2">
                    <button
                      className="min-h-11 text-xs text-destructive"
                      onClick={() => {
                        try {
                          deleteFlashcard(userId, epoch, row.id);
                          setDeleteId(null);
                          setRevealedId(null);
                          setStatus("Karte entfernt.");
                        } catch {
                          setStatus("Nicht entfernt.");
                        }
                      }}
                    >
                      Entfernen bestätigen
                    </button>
                    <button className="min-h-11 text-xs" onClick={() => setDeleteId(null)}>
                      Abbrechen
                    </button>
                  </div>
                ) : (
                  <button
                    className="min-h-11 text-xs text-muted-foreground"
                    onClick={() => setDeleteId(row.id)}
                  >
                    Entfernen
                  </button>
                )}
              </li>
            ))}
        </ul>
      </details>
      {status && (
        <p role="status" className="text-xs">
          {status}
        </p>
      )}
    </div>
  );
}
