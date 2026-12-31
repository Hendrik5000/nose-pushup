import { fromJSON, type SerovalJSON } from "seroval";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

test("a failed question is reported once and can be sent again", async ({ member: page }) => {
  let sent = 0;
  await page.route("**/_serverFn/**", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    sent++;
    await route.fulfill({ status: 500, contentType: "text/plain", body: "" });
  });
  await open(page, "/coach");
  await page.getByRole("button", { name: "Wie war meine Woche?" }).click();
  const alert = page.locator("main").getByRole("alert");
  await expect(alert).toBeVisible();
  await expect(page.getByText("Wie war meine Woche?")).toHaveCount(1);
  await expect(page.locator('[data-speaker="assistant"]')).toHaveCount(0);
  const before = sent;
  await alert.getByRole("button", { name: "Erneut senden" }).click();
  await expect.poll(() => sent).toBeGreaterThan(before);
  await expect(page.locator('[data-speaker="user"]')).toHaveCount(1);
  await expect(alert).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test("an exercise is only drafted; what was entered stands as a card and the chat can come back", async ({
  member: page,
}) => {
  const asked: string[] = [];
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: { messages?: { content: string }[] };
      });
    if (!sent || !sent.data?.messages) return route.fallback();
    asked.push(sent.data.messages.at(-1)!.content);
    const result = { reply: "**Stark!** Weiter so.", actions: ["Eingetragen: 12 × squat"] };
    await route.fulfill({ json: { result, context: {} } });
  });
  await open(page, "/coach");
  const field = page.getByRole("textbox", { name: "Nachricht an den Coach" });
  await page.getByRole("button", { name: "Kniebeugen" }).click();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue("Ich habe gerade 10 Kniebeugen gemacht");
  // The number is marked, so typing replaces it.
  await page.keyboard.type("12");
  await expect(field).toHaveValue("Ich habe gerade 12 Kniebeugen gemacht");
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Senden", exact: true }).click();
  await expect(page.getByText("12 Kniebeugen eingetragen")).toBeVisible();
  await expect(page.locator('[data-speaker="assistant"] strong').first()).toHaveText("Stark!");
  expect(asked).toEqual(["Ich habe gerade 12 Kniebeugen gemacht"]);

  await page.getByRole("button", { name: "Chat leeren" }).click();
  await expect(page.getByRole("heading", { name: "Dein Fitness-Coach" })).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("12 Kniebeugen eingetragen")).toBeVisible();
  await page.reload();
  await expect(page.getByText("12 Kniebeugen eingetragen")).toBeVisible();
  expect(await problems(page)).toEqual([]);

  await page.getByRole("button", { name: "Chat leeren" }).click();
  await field.fill("Neue Frage");
  await page.getByRole("button", { name: "Senden", exact: true }).click();
  await expect(page.getByText("Neue Frage", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("Der Chat wurde inzwischen fortgesetzt.")).toBeVisible();
  await expect(page.getByText("Neue Frage", { exact: true })).toBeVisible();
  await expect(page.getByText("Ich habe gerade 12 Kniebeugen gemacht")).toHaveCount(0);
});

test("unowned and other-account coach chats stay private and unchanged", async ({
  member: page,
}) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "coach-chat-v1",
      JSON.stringify([{ role: "user", content: "Meine alte Frage" }]),
    );
    for (const scope of ["unconfigured", "supabase%3Ahttps%3A%2F%2Falo-browser-test.invalid"]) {
      localStorage.setItem(
        `coach-chat-v1:v2:${scope}:00000000-0000-4000-8000-000000000002`,
        JSON.stringify([{ role: "user", content: "Anderes Konto" }]),
      );
    }
  });
  await open(page, "/coach");
  await expect(page.getByRole("heading", { name: "Dein Fitness-Coach" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Früheren Chat von diesem Gerät zeigen" }),
  ).toHaveCount(0);
  await expect(page.getByText("Meine alte Frage")).toHaveCount(0);
  await expect(page.getByText("Anderes Konto")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Dein Fitness-Coach" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("coach-chat-v1"))).toContain(
    "Meine alte Frage",
  );
  expect(
    await page.evaluate(() =>
      localStorage.getItem("coach-chat-v1:v2:unconfigured:00000000-0000-4000-8000-000000000002"),
    ),
  ).toContain("Anderes Konto");
});

for (const [width, height, design, scheme] of [
  [320, 620, "soft", "light"],
  [390, 740, "performance", "dark"],
  [1280, 900, "soft", "dark"],
] as const)
  test(`Coach uses one compact header and keeps the composer visible (${width}px, ${design})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript(
      ([style, mode]) => {
        localStorage.setItem("np-design-style", style);
        localStorage.setItem("alo-theme-mode", mode);
      },
      [design, scheme],
    );
    await page.setViewportSize({ width, height });
    await open(page, "/coach");
    const main = page.locator("main[data-studio-coach]");
    await expect(main.getByRole("heading", { name: "Health Coach", level: 1 })).toHaveCount(1);
    await expect(main.getByRole("link", { name: "Zur Alo-Startseite" })).toBeVisible();
    await expect(main.getByRole("complementary", { name: "Training" })).toHaveCount(0);
    const thread = main.getByRole("region", { name: "Chatverlauf" });
    const composer = main.locator(".alo-coach-composer");
    const field = main.getByRole("textbox", { name: "Nachricht an den Coach" });
    await expect(field).toBeVisible();
    const [mainBox, threadBox, composerBox] = await Promise.all([
      main.boundingBox(),
      thread.boundingBox(),
      composer.boundingBox(),
    ]);
    // Respect Alo's existing readable desktop conversation cap and actual theme padding.
    // The mobile Coach owns its narrow 12px edge, rather than a second navigation column.
    const expectedWidth = await main.evaluate((element) => {
      const style = getComputedStyle(element);
      const inner =
        element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const cap = 64 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      return window.innerWidth >= 1200 ? Math.min(inner, cap) : inner;
    });
    expect(Math.abs(threadBox!.width - expectedWidth)).toBeLessThan(3);
    expect(Math.abs(threadBox!.width - composerBox!.width)).toBeLessThan(3);
    if (width <= 420) expect(threadBox!.width).toBeGreaterThanOrEqual(mainBox!.width - 26);
    expect(composerBox!.y + composerBox!.height).toBeLessThanOrEqual(height);
    expect(composerBox!.x + composerBox!.width).toBeLessThanOrEqual(width);
    expect(threadBox!.y + threadBox!.height).toBeLessThanOrEqual(composerBox!.y + 1);
    await main.getByRole("button", { name: "Kniebeugen" }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("Ich habe gerade 10 Kniebeugen gemacht");
    expect(await problems(page)).toEqual([]);
  });
