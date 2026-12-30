import type { Page, Request } from "@playwright/test";
import { open, problems } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";
import { liveUpdates } from "./realtime";

const me = "00000000-0000-4000-8000-000000000001";
const minute = 60_000;

const chats = (page: Page) => page.getByRole("complementary", { name: "Chats und Räume" });
const field = (page: Page) => page.getByRole("textbox", { name: "Nachricht in Nexus Chat" });
const thread = (page: Page) => page.getByLabel("Nachrichtenverlauf");
const titles = (page: Page) => chats(page).locator(".nx-chat strong").allTextContents();

type Tables = Awaited<ReturnType<typeof fillAccount>>;

const roomNamed = (tables: Tables, name: string) =>
  String(tables.rooms.find((room) => room.name === name)?.id);

/** A full account; `read` says up to when a room was read on this device. */
async function openChats(
  page: Page,
  read: (tables: Tables) => Record<string, unknown> = () => ({}),
) {
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const lastRead = Object.fromEntries(
    Object.entries(read(tables)).map(([name, at]) => [`room:${roomNamed(tables, name)}`, at]),
  );
  await page.addInitScript(
    ([key, prefs]) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, prefs);
    },
    [
      `np-chat-prefs:${me}`,
      JSON.stringify({ mutedRoomIds: [], favoriteRoomIds: [], pinnedMessageIds: [], lastRead }),
    ],
  );
  return tables;
}

const rounds = (tables: Tables) =>
  tables.messages.filter(({ content }) => String(content).startsWith("Runde"));

async function enter(page: Page, name: RegExp) {
  await chats(page).getByRole("button", { name }).click();
  await expect(thread(page).locator(".nx-row").first()).toBeVisible();
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("the list needs few requests, shows unread counts and the latest chat first", async ({
    member: page,
  }) => {
    // One room was read before, the others were never opened.
    const tables = await openChats(page, () => ({ "Leerer Raum": new Date().toISOString() }));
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

  test("a message sent again while the chat is still loading stays in view", async ({
    member: page,
  }) => {
    const tables = await openChats(page);
    const room = roomNamed(tables, "Runden zählen");
    let offline = true;
    let slow = false;
    let arrive = () => {};
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    await page.route("**/rest/v1/messages*", async (route) => {
      const request = route.request();
      if (request.method() === "POST")
        return offline ? route.abort("internetdisconnected") : route.fallback();
      const oneRoom = new URL(request.url()).searchParams.get("room_id") === `eq.${room}`;
      if (!slow || request.method() !== "GET" || !oneRoom) return route.fallback();
      // Read before the message was there, answered long after it.
      const json = tables.messages.filter(({ room_id }) => room_id === room).reverse();
      await arrived;
      return route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
    });
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await field(page).fill("Bin gleich da");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    const row = thread(page).locator(".nx-row", { hasText: "Bin gleich da" });
    await expect(row.getByText("Nicht gesendet")).toBeVisible();

    slow = true;
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await expect(thread(page).locator(".nx-row")).toHaveCount(1);
    offline = false;
    await row.getByRole("button", { name: "Erneut senden" }).click();
    await expect
      .poll(() => tables.messages.filter(({ content }) => content === "Bin gleich da").length)
      .toBe(1);
    await page.waitForTimeout(500);
    arrive();
    await expect(thread(page).locator(".nx-row", { hasText: "Runde" }).last()).toBeVisible();
    await expect(row).toHaveCount(1);
    await expect(row.getByRole("button", { name: "Weitere Nachrichtenaktionen" })).toBeAttached();
  });

  test("a message goes to Mira as an editable draft, never on its own", async ({
    member: page,
  }) => {
    await openChats(page);
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    const row = thread(page).locator(".nx-row", { hasText: "Runde" }).last();
    const discuss = async () => {
      await row.locator(".nx-bubble").click({ button: "right" });
      await page.getByRole("button", { name: "Mit Mira besprechen" }).click();
      return page.getByRole("dialog", { name: "Mit Mira besprechen" });
    };
    const sheet = await discuss();
    const text = sheet.getByRole("textbox", { name: "Text für Mira bearbeiten" });
    const original = await text.inputValue();
    expect(original).toMatch(/^Runde/);
    // The message is there once, all of it can be read, and nothing covers it with a keyboard.
    await expect(sheet.getByText(original)).toHaveCount(1);
    await expect(text).not.toBeFocused();
    expect(await problems(page)).toEqual([]);

    await text.fill("Erste Frage");
    await sheet.getByRole("button", { name: "In Mira öffnen" }).click();
    await expect(page).toHaveURL(/\/ai$/);
    const mira = page.getByRole("textbox", { name: "Deine Frage an Mira" });
    await expect(mira).toHaveValue("Erste Frage");

    // A second message finds the first one waiting and asks where it belongs.
    await open(page, "/chat");
    await enter(page, /Runden zählen/);
    await discuss();
    await expect(sheet.getByRole("group", { name: "Dein Text in Mira" })).toHaveText("Erste Frage");
    await expect(sheet.getByRole("radio", { name: "Dazuschreiben" })).toBeChecked();
    await text.fill("Zweite Frage");
    expect(await problems(page)).toEqual([]);
    await sheet.getByRole("button", { name: "In Mira öffnen" }).click();
    await expect(mira).toHaveValue("Erste Frage\n\nZweite Frage");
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
    const tables = await openChats(page, (all) => ({
      "Runden zählen": rounds(all)[39].created_at,
    }));
    const unread = rounds(tables)
      .slice(40)
      .filter(({ user_id }) => user_id !== me);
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
    await expect(chats(page).getByRole("button", { name: /Runden zählen/ })).toBeVisible();
    await expect(
      chats(page).getByRole("button", { name: /Runden zählen.*ungelesen/s }),
    ).toHaveCount(0);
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
    const place = (scrollTo?: number) =>
      thread(page).evaluate((pane, target) => {
        if (target !== undefined) pane.scrollTop = target;
        const top = pane.getBoundingClientRect().top;
        const row = [...pane.querySelectorAll(".nx-row")].find(
          (candidate) => candidate.getBoundingClientRect().bottom > top,
        )!;
        return {
          text: row.textContent,
          top: row.getBoundingClientRect().top - top,
          at: pane.scrollTop,
        };
      }, scrollTo);
    // Scrolled and measured in one step, before the older messages can arrive.
    const before = await place(500);
    expect(before.at).toBe(500);
    await expect(entry(200)).toBeAttached();
    const after = await place();
    expect(after.at).toBeGreaterThan(1_000);
    expect(after.text).toBe(before.text);
    // A pane scrolls by whole pixels while rows have fractions of one.
    expect(Math.abs(after.top - before.top)).toBeLessThan(1);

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

test("messages of others arrive live, count, change and disappear without a reload", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const live = await liveUpdates(page);
  const tables = await openChats(page);
  const roomId = roomNamed(tables, "Runden zählen");
  const quiet = roomNamed(tables, "Leerer Raum");
  const [mia] = tables.messages.filter(({ user_id }) => user_id !== me);
  let index = 0;
  const say = (room_id: string, content: string) => {
    const message = {
      ...mia,
      id: `00000000-0000-4000-8096-${String(++index).padStart(12, "0")}`,
      room_id,
      content,
      created_at: new Date(Date.now() + index).toISOString(),
    };
    tables.messages.push(message);
    return message;
  };
  await open(page, "/chat");
  await enter(page, /Runden zählen/);
  await expect(thread(page).getByText("Runde 70", { exact: true })).toBeInViewport();
  await expect.poll(() => live.listeners("messages")).toBeGreaterThan(0);

  const asked: string[] = [];
  page.on("request", (request: Request) => {
    const { pathname } = new URL(request.url());
    if (/\/(rooms|conversations|messages)$/.test(pathname)) asked.push(pathname);
  });
  const hello = say(roomId, "Bin auch dabei");
  live.send("INSERT", "messages", hello);
  live.send("INSERT", "messages", hello);
  const row = thread(page).locator(".nx-row", { hasText: "Bin auch dabei" });
  await expect(row).toHaveCount(1);
  await expect(row).toBeInViewport();
  const inList = (name: RegExp) => chats(page).getByRole("button", { name });
  await expect(inList(/Runden zählen/)).toContainText("Bin auch dabei");
  await expect(inList(/Runden zählen.*ungelesen/s)).toHaveCount(0);

  // Another chat moves up and counts, the open one stays as it is.
  live.send("INSERT", "messages", say(quiet, "Hört mich wer?"));
  live.send("INSERT", "messages", say(quiet, "Hallo?"));
  await expect(inList(/Leerer Raum.*2 ungelesene Nachrichten/s)).toContainText("Hallo?");
  expect((await titles(page))[1]).toBe("Leerer Raum");
  await expect(thread(page).getByText("Hallo?")).toHaveCount(0);
  expect(asked).toEqual([]);

  const heart = { id: "1", message_id: hello.id, user_id: mia.user_id, emoji: "❤️" };
  live.send("INSERT", "message_reactions", heart);
  await expect(row.getByText("❤️")).toBeVisible();
  live.send("DELETE", "message_reactions", heart);
  await expect(row.getByText("❤️")).toHaveCount(0);

  Object.assign(hello, { content: "Bin doch nicht dabei", edited_at: new Date().toISOString() });
  live.send("UPDATE", "messages", hello);
  const edited = thread(page).locator(".nx-row", { hasText: "Bin doch nicht dabei" });
  await expect(edited).toBeVisible();
  await expect(inList(/Runden zählen/)).toContainText("Bin doch nicht dabei");
  tables.messages.splice(tables.messages.indexOf(hello), 1);
  live.send("DELETE", "messages", hello);
  await expect(edited).toHaveCount(0);
  await expect(inList(/Runden zählen/)).toContainText("Runde 70");

  // While reading further up, a new message does not pull anybody down.
  await thread(page).evaluate((pane) => pane.scrollBy(0, -900));
  const newest = page.getByRole("button", { name: /^Neueste Nachrichten/ });
  await expect(newest).toHaveAccessibleName("Neueste Nachrichten");
  live.send("INSERT", "messages", say(roomId, "Letzte Runde"));
  await expect(newest).toHaveAccessibleName("Neueste Nachrichten, 1 neue");
  await expect(thread(page).getByText("Letzte Runde")).not.toBeInViewport();
  await newest.click();
  await expect(thread(page).getByText("Letzte Runde")).toBeInViewport();

  // Nobody repeats what was said while the connection was gone, so it is fetched.
  await live.drop();
  say(roomId, "Im Funkloch gesagt");
  await expect(thread(page).getByText("Im Funkloch gesagt")).toBeVisible({ timeout: 30_000 });
});

test("the end of the chat stays in view when the menu opens or the window changes", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await openChats(page);
  await open(page, "/chat");
  await enter(page, /Frühsport Blankenese/);
  const last = thread(page).locator(".nx-row").last();
  const newest = page.getByRole("button", { name: /Neueste Nachrichten/ });
  await expect(last).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Bereichsmenü einblenden" }).click();
  await expect(page.getByRole("button", { name: "Bereichsmenü schließen" })).toBeVisible();
  await expect(last).toBeInViewport({ ratio: 1 });
  for (const size of [
    { width: 780, height: 600 },
    { width: 1200, height: 480 },
  ]) {
    await page.setViewportSize(size);
    await expect(last).toBeInViewport({ ratio: 1 });
    await expect(newest).toHaveCount(0);
  }
  await thread(page).evaluate((pane) => pane.scrollBy(0, -400));
  await expect(newest).toBeVisible();
  await page.setViewportSize({ width: 1000, height: 700 });
  await expect(newest).toBeVisible();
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
