import type { Page, Request } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

const me = "00000000-0000-4000-8000-000000000001";
const minute = 60_000;

const chats = (page: Page) => page.getByRole("complementary", { name: "Chats und Räume" });
const field = (page: Page) => page.getByRole("textbox", { name: "Nachricht in Nexus Chat" });
const thread = (page: Page) => page.getByLabel("Nachrichtenverlauf");
const titles = (page: Page) => chats(page).locator(".nx-chat strong").allTextContents();

/** A full account; `prefs` is what this device remembers about read chats and favourites. */
async function openChats(page: Page, prefs: object = {}) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  await page.addInitScript(
    ([owner, saved]) => {
      if (!localStorage.getItem(`np-chat-prefs:${owner}`))
        localStorage.setItem(`np-chat-prefs:${owner}`, saved);
    },
    [
      me,
      JSON.stringify({
        mutedRoomIds: [],
        favoriteRoomIds: [],
        pinnedMessageIds: [],
        lastRead: {},
        ...prefs,
      }),
    ],
  );
  return tables;
}

const roomNamed = (tables: Awaited<ReturnType<typeof fillAccount>>, name: string) =>
  String(tables.rooms.find((room) => room.name === name)?.id);

async function enter(page: Page, name: RegExp) {
  await chats(page).getByRole("button", { name }).click();
  await expect(thread(page).locator(".nx-row").first()).toBeVisible();
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the list needs few requests, shows unread counts and the latest chat first", async ({
    member: page,
  }) => {
    const tables = await openChats(page);
    // Two more rooms with a conversation each: the number of requests must not grow with them.
    for (const index of [1, 2]) {
      const id = `00000000-0000-4000-8099-00000000000${index}`;
      tables.rooms.push({ id, name: `Weiterer Raum ${index}`, description: null });
      tables.messages.push({
        ...tables.messages[0],
        id: `00000000-0000-4000-8098-00000000000${index}`,
        room_id: id,
        content: "Kurze Frage",
        created_at: new Date(Date.now() - index * minute).toISOString(),
      });
    }
    const asked: string[] = [];
    page.on("request", (request: Request) => {
      const { pathname } = new URL(request.url());
      if (request.method() !== "OPTIONS" && /\/(rooms|conversations|messages)$/.test(pathname))
        asked.push(pathname);
    });
    await open(page, "/chat");
    await expect(chats(page).getByText("Kurze Frage")).toHaveCount(2);

    expect((await titles(page)).slice(1, 4)).toEqual([
      "Weiterer Raum 1",
      "Weiterer Raum 2",
      "Frühsport Blankenese",
    ]);
    await expect(
      chats(page).getByRole("button", { name: /Runden zählen.*52 ungelesene Nachrichten/s }),
    ).toBeVisible();
    // Formatting signs are for the bubble, not for the preview.
    await expect(chats(page).getByText("Wichtig: Halle ist ab 10 Uhr belegt.")).toBeVisible();
    expect(asked.filter((path) => path.endsWith("/messages"))).toEqual([]);

    asked.length = 0;
    await enter(page, /Frühsport Blankenese/);
    await expect(thread(page).getByText("Sehr schön geworden")).toBeVisible();
    expect(asked.filter((path) => path.endsWith("/messages"))).toHaveLength(1);
    expect(asked.filter((path) => path.endsWith("/rooms"))).toHaveLength(0);
  });

  test("links open, bold text is bold, and nothing from a message runs as code", async ({
    member: page,
  }) => {
    const tables = await openChats(page);
    tables.messages.push({
      ...tables.messages[0],
      id: "00000000-0000-4000-8098-000000000009",
      content: "<img src=x onerror=alert(1)> javascript:alert(1) www.alo.example/plan.",
      created_at: new Date().toISOString(),
    });
    await open(page, "/chat");
    await enter(page, /Frühsport Blankenese/);
    const link = thread(page).getByRole("link", { name: /wetter\.example/ });
    await expect(link).toHaveAttribute("href", /^https:\/\/www\.wetter\.example\//);
    await expect(link).toHaveAttribute("rel", /noopener/);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(thread(page).locator("strong", { hasText: "Wichtig:" })).toBeVisible();

    const strange = thread(page).getByText("onerror=alert(1)");
    await expect(strange).toBeVisible();
    await expect(strange.locator("img")).toHaveCount(0);
    await expect(strange.getByRole("link")).toHaveCount(1);
    await expect(strange.getByRole("link")).toHaveAttribute("href", "https://www.alo.example/plan");
  });

  test("a message appears at once, survives a lost connection and is sent only once", async ({
    member: page,
  }) => {
    const tables = await openChats(page);
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    const row = thread(page).locator(".nx-row", { hasText: "Bin gleich da" });

    let offline = true;
    const ids = new Set<string>();
    await page.route("**/rest/v1/messages*", (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      ids.add((route.request().postDataJSON() as { id: string }).id);
      return offline ? route.abort("internetdisconnected") : route.fallback();
    });
    await field(page).fill("Bin gleich da");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    await expect(row).toBeVisible();
    await expect(field(page)).toHaveValue("");
    await expect(row.getByText("Nicht gesendet")).toBeVisible();

    // The text is still there after a restart.
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await expect(row.getByText("Nicht gesendet")).toBeVisible();

    offline = false;
    await row.getByRole("button", { name: "Erneut senden" }).click();
    await expect(row.getByText("Nicht gesendet")).toHaveCount(0);
    await expect(row.getByRole("button", { name: "Weitere Nachrichtenaktionen" })).toBeAttached();
    await expect(row).toHaveCount(1);
    expect(ids.size).toBe(1);
    expect(tables.messages.filter(({ content }) => content === "Bin gleich da")).toHaveLength(1);

    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await expect(row).toHaveCount(1);
  });

  test("an unsent message can be discarded", async ({ member: page }) => {
    const tables = await openChats(page);
    await page.route("**/rest/v1/messages*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await field(page).fill("Doch nicht");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    await page.getByRole("button", { name: "Verwerfen" }).click();
    await expect(thread(page).getByText("Doch nicht")).toHaveCount(0);
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await expect(thread(page).getByText("Doch nicht")).toHaveCount(0);
    expect(tables.messages.some(({ content }) => content === "Doch nicht")).toBe(false);
  });

  test("a lost answer does not send a message twice", async ({ member: page }) => {
    const tables = await openChats(page);
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    // The backend keeps the message, but its confirmation never arrives.
    let first = true;
    await page.route("**/rest/v1/messages*", (route) => {
      if (route.request().method() !== "POST" || !first) return route.fallback();
      first = false;
      tables.messages.push({
        ...tables.messages[0],
        ...(route.request().postDataJSON() as object),
        created_at: new Date().toISOString(),
      });
      return route.abort("connectionreset");
    });
    await field(page).fill("Kommt an");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    const row = thread(page).locator(".nx-row", { hasText: "Kommt an" });
    await row.getByRole("button", { name: "Erneut senden" }).click();
    await expect(row.getByText("Nicht gesendet")).toHaveCount(0);
    await expect(row).toHaveCount(1);
    expect(tables.messages.filter(({ content }) => content === "Kommt an")).toHaveLength(1);
  });

  test("reading starts at the first unread message", async ({ member: page }) => {
    const tables = await openChats(page);
    const rounds = tables.messages.filter(({ content }) => String(content).startsWith("Runde"));
    const read = rounds[39];
    const unread = rounds.slice(40).filter(({ user_id }) => user_id !== me);
    const roomId = roomNamed(tables, "Runden zählen");
    await page.addInitScript(
      ([owner, room, at]) => {
        const key = `np-chat-prefs:${owner}`;
        const prefs = JSON.parse(localStorage.getItem(key) ?? "{}");
        if (!prefs.lastRead?.[`room:${room}`]) {
          prefs.lastRead = { ...prefs.lastRead, [`room:${room}`]: at };
          localStorage.setItem(key, JSON.stringify(prefs));
        }
      },
      [me, roomId, String(read.created_at)],
    );
    await open(page, "/chat");
    const label = `${unread.length} ungelesene Nachrichten`;
    await expect(
      chats(page).getByRole("button", { name: new RegExp(`Runden zählen.*${label}`, "s") }),
    ).toBeVisible();
    await enter(page, /Runden zählen/);
    await expect(thread(page).getByText(label)).toBeInViewport();
    await expect(
      thread(page).getByText(String(unread[0].content), { exact: true }),
    ).toBeInViewport();
    await expect(thread(page).getByText("Runde 70", { exact: true })).not.toBeInViewport();

    await page.getByRole("button", { name: "Neueste Nachrichten" }).click();
    await expect(thread(page).getByText("Runde 70", { exact: true })).toBeInViewport();
    await page.getByRole("button", { name: "Zur Chatliste" }).click();
    await expect(chats(page).getByRole("button", { name: /Runden zählen/ })).not.toContainText(
      String(unread.length),
    );
  });

  test("older messages load above without moving what is being read", async ({ member: page }) => {
    const tables = await openChats(page);
    const roomId = roomNamed(tables, "Leerer Raum");
    for (let index = 0; index < 430; index++)
      tables.messages.push({
        ...tables.messages[0],
        id: `00000000-0000-4000-8097-${String(index).padStart(12, "0")}`,
        room_id: roomId,
        content: `Eintrag ${index + 1}`,
        // Many messages of one moment must not get lost between two pages.
        created_at: new Date(Date.now() - (430 - (index - (index % 5))) * minute).toISOString(),
      });
    await open(page, "/chat");
    await enter(page, /Leerer Raum/);
    const entry = (index: number) => thread(page).getByText(`Eintrag ${index}`, { exact: true });
    await expect(entry(430)).toBeInViewport();
    await expect(entry(200)).toHaveCount(0);

    await entry(260).scrollIntoViewIfNeeded();
    await thread(page).evaluate((pane) => pane.scrollTo(0, 500));
    const place = () =>
      thread(page).evaluate((pane) => {
        const top = pane.getBoundingClientRect().top;
        const row = [...pane.querySelectorAll(".nx-row")].find(
          (candidate) => candidate.getBoundingClientRect().bottom > top,
        )!;
        return `${row.textContent} ${Math.round(row.getBoundingClientRect().top - top)}`;
      });
    const before = await place();
    await expect(entry(200)).toBeAttached();
    expect(await place()).toBe(before);

    await expect(async () => {
      await thread(page).evaluate((pane) => pane.scrollTo(0, 0));
      await expect(entry(1)).toBeAttached({ timeout: 2_000 });
    }).toPass();
    await expect(page.getByRole("button", { name: "Ältere Nachrichten laden" })).toHaveCount(0);
    for (const index of [1, 2, 31, 32, 33, 34, 35, 230, 231, 232, 430])
      await expect(entry(index)).toHaveCount(1);
  });

  test("a broken connection keeps the chat readable and says what is missing", async ({
    member: page,
  }) => {
    await openChats(page);
    let broken = true;
    await page.route("**/rest/v1/rpc/get_my_dms", (route) =>
      broken ? route.abort() : route.fallback(),
    );
    await open(page, "/chat");
    await expect(chats(page).getByText("Direktnachrichten konnten nicht geladen")).toBeVisible();
    await expect(chats(page).getByText("Noch keine Direktnachrichten")).toHaveCount(0);
    await expect(chats(page).getByRole("button", { name: /Frühsport/ })).toBeVisible();
    broken = false;
    await chats(page).getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(chats(page).getByRole("button", { name: /Revanche/ })).toBeVisible();
    await expect(chats(page).getByText("konnten nicht geladen")).toHaveCount(0);
  });
});

for (const [width, scheme] of [
  [320, "dark"],
  [390, "light"],
  [1280, "dark"],
] as const)
  test(`conversation with every kind of message is readable at ${width} px (${scheme})`, async ({
    member: page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await openChats(page);
    await page.route("**/rest/v1/messages*", (route) =>
      route.request().method() === "POST" ? route.abort() : route.fallback(),
    );
    await open(page, "/chat");
    await enter(page, /Frühsport Blankenese/);
    await field(page).fill(`Hallo https://alo.example/${"lang".repeat(30)} *wichtig* \`code\``);
    await field(page).press("Enter");
    await expect(thread(page).getByText("Nicht gesendet")).toBeVisible();
    for (const top of [0, 100_000]) {
      await thread(page).evaluate((pane, y) => pane.scrollTo(0, y), top);
      expect(await problems(page)).toEqual([]);
    }
    const wide = await thread(page).evaluate((pane) => pane.scrollWidth - pane.clientWidth);
    expect(wide).toBeLessThanOrEqual(0);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  });
