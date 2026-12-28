import type { Page } from "@playwright/test";
import { fromJSON, toCrossJSONAsync, type SerovalJSON } from "seroval";

type Message = { role: "user" | "assistant"; content: string } & Record<string, unknown>;
type Session = { id: string; title: string; updatedAt: string; messages: Message[] };
export type MiraRequest = {
  messages: { role: string; content: string }[];
  systemExtra?: string;
};

const user = "00000000-0000-4000-8000-000000000001";
const minute = 60_000;

const plan = `## Zwei Wochen bis zum neuen Bestwert

Du schaffst gerade **42 Liegestütze** am Stück. Mit diesem Plan kommst du realistisch auf 48 bis 50.

| Tag | Einheit | Pause |
| --- | --- | --- |
| Montag | 5 × 21 Liegestütze | 90 Sekunden |
| Mittwoch | 4 × 25, dazu 3 × 40 Sekunden Plank | 2 Minuten |
| Freitag | 3 Sätze bis kurz vor Schluss | 3 Minuten |

1. Beginne jede Einheit mit fünf Minuten Aufwärmen für Schultern und Handgelenke.
2. Höre auf, sobald die Hüfte absinkt. Saubere Wiederholungen zählen mehr als viele.
3. Teste den neuen Bestwert am zweiten Sonntag, **nach zwei Ruhetagen**.

> Bei Schmerzen im Handgelenk hilft es, auf Fäusten oder Griffen zu trainieren.

Woran du merkst, dass du bereit bist:

- Der letzte Satz am Freitag fühlt sich noch kontrolliert an.
- Du schläfst gut und hast morgens keinen Muskelkater.
- Die ersten 30 Wiederholungen gehen ohne Pause.`;

const code = `So zählst du die Wiederholungen pro Woche:

\`\`\`ts
export function repsPerWeek(sets: { reps: number; day: string }[]) {
  const weeks = new Map<string, number>();
  for (const { reps, day } of sets) weeks.set(weekOf(day), (weeks.get(weekOf(day)) ?? 0) + reps);
  return [...weeks].map(([week, total]) => ({ week, total, average: Math.round(total / 7) }));
}
\`\`\`

\`weekOf\` liefert den Montag der Woche. Mehr dazu steht unter https://www.alo.example/entwickler/auswertung/wochen-und-monate?ansicht=ausfuehrlich.`;

const story =
  "Am Hafen liegt morgens noch Nebel, und die ersten Schritte sind immer die schwersten. ".repeat(
    40,
  );

const chat = (index: number, title: string, minutesAgo: number, messages: Message[]): Session => ({
  id: `chat-${index}`,
  title,
  updatedAt: new Date(Date.now() - minutesAgo * minute).toISOString(),
  messages,
});

export const miraSessions = (): Session[] => [
  chat(1, "Bestwert bei Liegestützen steigern", 5, [
    { role: "user", content: "Wie schaffe ich mehr Liegestütze am Stück?" },
    { role: "assistant", content: plan, answerRating: "up" },
    { role: "user", content: "Und wie werte ich das selbst aus?" },
    { role: "assistant", content: code },
  ]),
  chat(2, "Geschichten vom Hafen", 90, [
    { role: "user", content: "Schreib mir eine lange Geschichte über das Laufen am Hafen" },
    { role: "assistant", content: story },
    { role: "user", content: "Weiter" },
    { role: "assistant", content: story },
    { role: "user", content: "Noch ein Kapitel" },
    { role: "assistant", content: story },
    { role: "user", content: "Und wie geht es aus?" },
    { role: "assistant", content: story },
  ]),
  ...Array.from({ length: 24 }, (_, index) =>
    chat(
      index + 3,
      `Frage ${index + 1} zum Einkauf für das gemeinsame Kochen`,
      1500 * (index + 1),
      [
        { role: "user", content: `Was brauche ich für Suppe Nummer ${index + 1}?` },
        { role: "assistant", content: "Linsen, Möhren, Sellerie und Brühe." },
      ],
    ),
  ),
];

/** Chats that were kept on this device, and an answer for everything that is sent to Mira. */
export async function fillMira(
  page: Page,
  answer: (request: MiraRequest) => Promise<string> | string = () => "Gern. Hier ist die Antwort.",
) {
  const records = miraSessions().map((session) => ({
    id: `mira:${session.id}`,
    kind: "mira",
    body: session,
    updatedAt: session.updatedAt,
    revision: 0,
    dirty: true,
    deleted: false,
  }));
  await page.addInitScript(
    ([owner, saved]) => {
      const key = `alo-workspace:v2:unconfigured:${owner}`;
      if (!localStorage.getItem(key)) localStorage.setItem(key, saved);
    },
    [user, JSON.stringify(records)],
  );
  const requests: MiraRequest[] = [];
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent = body && (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: MiraRequest });
    if (!sent || !sent.data?.messages) return route.fallback();
    requests.push(sent.data);
    if (await page.evaluate(() => !navigator.onLine)) return route.abort("internetdisconnected");
    try {
      const reply = await answer(sent.data);
      const result = { reply, provider: "google", model: "test", task: "general" };
      await route.fulfill({ json: { result, context: {} } });
    } catch (error) {
      // An answer with markup stands for a crashed server; everything else is an error Alo reports.
      const { message } = error as Error;
      const crashed = message.startsWith("<");
      await route.fulfill({
        status: 500,
        contentType: crashed ? "text/html" : "application/json",
        headers: crashed ? {} : { "x-tss-serialized": "true" },
        body: crashed
          ? message
          : JSON.stringify(await toCrossJSONAsync(new Error(message), { refs: new Map() })),
      });
    }
  });
  return requests;
}

/** A key only lives in memory, so it is set in the running app. Nothing is ever sent to Google. */
export async function connectMira(page: Page) {
  await page.evaluate(async (owner) => {
    const path = "/src/lib/ai-providers.ts";
    const { loadProviders, saveProviders } = (await import(
      path
    )) as typeof import("../../src/lib/ai-providers");
    saveProviders(
      loadProviders(owner).map((provider) =>
        provider.id === "google" ? { ...provider, enabled: true, apiKey: "test-only" } : provider,
      ),
      owner,
    );
  }, user);
}
