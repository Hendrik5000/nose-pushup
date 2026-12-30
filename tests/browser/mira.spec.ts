import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { connectMira, fillMira, miraSessions } from "./filled-mira";

const field = (page: Page) => page.getByRole("textbox", { name: "Deine Frage an Mira" });
const send = (page: Page) => page.getByRole("button", { name: "Nachricht senden" });
const stop = (page: Page) => page.getByRole("button", { name: "Antwort stoppen" });
const list = (page: Page) => page.locator(".alo-classic-mira-messages, .sport-chat-stage").first();
const own = (page: Page, text: string) => page.locator(".mi-question", { hasText: text });

/** Opens one saved chat the way Alo's search does. */
async function openChat(page: Page, id: string) {
  await page.goto("/ai");
  await expect(field(page)).toBeVisible();
  await page.evaluate((chat) => {
    sessionStorage.setItem("alo-open-mira", chat);
    window.dispatchEvent(new Event("alo-remote-applied"));
  }, id);
  await expect(list(page).locator(".mi-turn").first()).toBeVisible();
  await connectMira(page);
}
async function ask(page: Page, text: string) {
  await field(page).fill(text);
  await send(page).click();
}
/** An answer that arrives when the test says so. */
function later(reply: string) {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  return { answer: () => gate.then(() => reply), release: () => release() };
}
const savedChat = (page: Page, id: string) =>
  page.evaluate((record) => {
    const key = Object.keys(localStorage).find((name) => name.startsWith("alo-workspace:"))!;
    const rows = JSON.parse(localStorage.getItem(key)!) as {
      id: string;
      body: { title: string; messages: { role: string; content: string }[] };
    }[];
    return rows.find((row) => row.id === record)?.body;
  }, `mira:${id}`);

test("a long chat keeps getting answers, and the new question never covers older text", async ({
  member: page,
}) => {
  const waiting = later("Am Ende kommt die Sonne heraus.");
  const requests = await fillMira(page, waiting.answer);
  await openChat(page, "chat-2");
  await ask(page, "Und wie geht es weiter?");
  await expect(page.getByText("Mira denkt nach")).toBeVisible();

  const overlap = await list(page).evaluate((node) => {
    const boxes = [...node.children].map((child) => child.getBoundingClientRect());
    return boxes.some((box, index) => index > 0 && box.top < boxes[index - 1].bottom - 1);
  });
  expect(overlap).toBe(false);
  await expect(own(page, "Und wie geht es weiter?")).toBeInViewport();

  // The server refuses more than 12,000 characters; the newest messages go along.
  await expect.poll(() => requests.length).toBe(1);
  const { messages } = requests[0];
  const size = messages.reduce((sum, message) => sum + message.content.length, 0);
  expect(size).toBeLessThanOrEqual(12_000);
  expect(messages.at(-1)?.content).toBe("Und wie geht es weiter?");
  expect(messages[0].role).toBe("user");

  waiting.release();
  await expect(page.getByText("Am Ende kommt die Sonne heraus.").first()).toBeVisible();
  await expect(own(page, "Und wie geht es weiter?")).toBeInViewport();
  const saved = await savedChat(page, "chat-2");
  expect(saved?.messages).toHaveLength(10);
  expect(saved?.title).toBe("Geschichten vom Hafen");
});

test("an answer can be stopped, stays in the chat and can be asked again", async ({
  member: page,
}) => {
  let count = 0;
  const waiting = later("Zu spät");
  await fillMira(page, () => (++count === 1 ? waiting.answer() : "Hier ist sie doch noch."));
  await openChat(page, "chat-3");
  await ask(page, "Reicht das für vier Personen?");
  await stop(page).click();
  await expect(page.getByText("Noch keine Antwort.")).toBeVisible();
  await expect(send(page)).toBeVisible();
  await expect(field(page)).toBeFocused();

  waiting.release();
  await page.waitForTimeout(300);
  await expect(page.getByText("Zu spät")).toHaveCount(0);

  await page.getByRole("button", { name: "Erneut fragen" }).click();
  await expect(page.getByText("Hier ist sie doch noch.").first()).toBeVisible();
  await expect(page.getByText("Noch keine Antwort.")).toHaveCount(0);
  await expect(own(page, "Reicht das für vier Personen?")).toHaveCount(1);
});

test("changing the chat leaves the answer running and the next chat free to use", async ({
  member: page,
}) => {
  const waiting = later("Mit Linsen klappt es.");
  await fillMira(page, ({ messages }) =>
    messages.at(-1)?.content === "Geht es auch vegan?" ? waiting.answer() : "Sofort beantwortet.",
  );
  await openChat(page, "chat-3");
  await ask(page, "Geht es auch vegan?");
  await expect(stop(page)).toBeVisible();

  await page.evaluate(() => {
    sessionStorage.setItem("alo-open-mira", "chat-4");
    window.dispatchEvent(new Event("alo-remote-applied"));
  });
  await expect(own(page, "Suppe Nummer 2?")).toBeVisible();
  await expect(own(page, "Geht es auch vegan?")).toHaveCount(0);
  await ask(page, "Und hier?");
  await expect(page.getByText("Sofort beantwortet.").first()).toBeVisible();

  waiting.release();
  const note = page.getByText("Mira hat geantwortet");
  await expect(note).toBeVisible();
  await page.getByRole("button", { name: "Ansehen" }).click();
  await expect(own(page, "Geht es auch vegan?")).toHaveCount(1);
  await expect(page.getByText("Mit Linsen klappt es.").first()).toBeVisible();
  await expect(page.getByText("Sofort beantwortet.")).toHaveCount(0);
});

// On a slow phone the page needs several steps to come back, and none may lose the question.
for (const slower of [1, 6])
  test(`another app in between: Mira shows the running question again, then its answer (${slower}x slower)`, async ({
    member: page,
  }) => {
    const waiting = later("Ungefähr zwanzig Minuten.");
    await fillMira(page, waiting.answer);
    await openChat(page, "chat-3");
    await ask(page, "Wie lange dauert das?");
    await expect(stop(page)).toBeVisible();
    const phone = await page.context().newCDPSession(page);
    await phone.send("Emulation.setCPUThrottlingRate", { rate: slower });

    const dock = page.getByRole("navigation", { name: "Alo-Dock" });
    await dock.getByRole("link", { name: "Einstellungen", exact: true }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await dock.getByRole("link", { name: "Mira", exact: true }).click();
    await expect(own(page, "Wie lange dauert das?")).toHaveCount(1);
    await expect(stop(page)).toBeVisible();

    waiting.release();
    await expect(page.getByText("Ungefähr zwanzig Minuten.").first()).toBeVisible();
    await expect(own(page, "Wie lange dauert das?")).toHaveCount(1);
    expect((await savedChat(page, "chat-3"))?.messages).toHaveLength(4);
  });

test("a reload in the middle of an answer keeps the question", async ({ member: page }) => {
  await fillMira(page, later("Nie").answer);
  await openChat(page, "chat-3");
  await ask(page, "Bleibt meine Frage erhalten?");
  await expect(stop(page)).toBeVisible();
  await openChat(page, "chat-3");
  // Browsers differ in whether the page still learns that its request was cut off. Then the
  // text is back in the field; otherwise it stands in the chat and can be asked again.
  const inField = field(page).and(page.locator(":not(:placeholder-shown)"));
  const inChat = page.getByRole("button", { name: "Erneut fragen" });
  await expect(inField.or(inChat)).toBeVisible();
  expect(
    (await own(page, "Bleibt meine Frage erhalten?").count()) +
      ((await field(page).inputValue()) === "Bleibt meine Frage erhalten?" ? 1 : 0),
  ).toBe(1);
});

test("what was typed a moment ago survives a reload and a change of chat", async ({
  member: page,
}) => {
  await fillMira(page, () => "Gern.");
  await openChat(page, "chat-3");
  await field(page).fill("Halb fertige Frage");
  await openChat(page, "chat-3");
  await expect(field(page)).toHaveValue("Halb fertige Frage");
  // The unsent text belongs to Mira, not to one chat, so it comes along.
  await field(page).fill("Halb fertige Frage, länger");
  await page.evaluate(() => {
    sessionStorage.setItem("alo-open-mira", "chat-1");
    window.dispatchEvent(new Event("alo-remote-applied"));
  });
  await expect(field(page)).toHaveValue("Halb fertige Frage, länger");
});

test("a broken connection and a server error say in German what happened", async ({
  member: page,
}) => {
  let count = 0;
  await fillMira(page, () => {
    if (++count === 1) throw new Error("<html>Internal Server Error</html>");
    return "Jetzt klappt es.";
  });
  await openChat(page, "chat-3");
  await ask(page, "Kommt das an?");
  await expect(page.getByRole("alert")).toHaveText(/gerade nicht erreichbar/);
  await expect(field(page)).toHaveValue("Kommt das an?");
  await expect(own(page, "Kommt das an?")).toHaveCount(0);
  expect((await savedChat(page, "chat-3"))?.messages).toHaveLength(2);

  await page.context().setOffline(true);
  await send(page).click();
  await expect(page.getByRole("alert")).toHaveText(/Keine Verbindung zum Internet/);
  await expect(field(page)).toHaveValue("Kommt das an?");

  await page.context().setOffline(false);
  await send(page).click();
  await expect(page.getByText("Jetzt klappt es.").first()).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a text that is too long is refused before anything is sent", async ({ member: page }) => {
  const requests = await fillMira(page);
  await openChat(page, "chat-3");
  const text = "Ein sehr langer Aufsatz. ".repeat(520);
  await ask(page, text);
  await expect(page.getByRole("alert")).toHaveText(/höchstens 12\.000/);
  await expect(field(page)).toHaveValue(text);
  expect(requests).toHaveLength(0);

  // Anything up to that length arrives whole.
  const allowed = "Ein langer Aufsatz. ".repeat(550).trim();
  await ask(page, allowed);
  await expect(page.getByText("Gern. Hier ist die Antwort.").first()).toBeVisible();
  expect(requests[0].messages.at(-1)?.content).toBe(allowed);
});

test("an old chat keeps its beginning, and a button leads back down", async ({ member: page }) => {
  await fillMira(page);
  await page.addInitScript(() => {
    const key = Object.keys(localStorage).find((name) => name.startsWith("alo-workspace:"));
    if (!key || sessionStorage.getItem("grown")) return;
    const rows = JSON.parse(localStorage.getItem(key)!);
    const chat = rows.find((row: { id: string }) => row.id === "mira:chat-5");
    chat.body.messages = Array.from({ length: 120 }, (_, index) => ({
      role: index % 2 ? "assistant" : "user",
      content: `Nachricht ${index + 1}`,
    }));
    localStorage.setItem(key, JSON.stringify(rows));
    sessionStorage.setItem("grown", "1");
  });
  await openChat(page, "chat-5");
  await expect(page.getByText("Nachricht 120", { exact: true })).toBeInViewport();
  await ask(page, "Noch eine");
  await expect(page.getByText("Gern. Hier ist die Antwort.").first()).toBeVisible();
  const saved = await savedChat(page, "chat-5");
  expect(saved?.messages).toHaveLength(122);
  expect(saved?.messages[0].content).toBe("Nachricht 1");

  const down = page.getByRole("button", { name: "Zum Ende des Gesprächs" });
  await expect(down).toHaveCount(0);
  await list(page).evaluate((node) => node.scrollTo(0, 0));
  await down.click();
  await expect(page.getByText("Gern. Hier ist die Antwort.").first()).toBeInViewport();
  await expect(down).toHaveCount(0);
});

test("long answers, tables and code fit on a narrow phone", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await fillMira(page);
  expect(miraSessions()[0].messages).toHaveLength(4);
  await openChat(page, "chat-1");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  const wide = await list(page).evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(wide).toBeLessThanOrEqual(1);
});
