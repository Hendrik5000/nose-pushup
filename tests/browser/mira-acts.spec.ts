import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

const say = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: "Deine Frage an Mira" }).fill(text);
  await page.getByRole("button", { name: "Nachricht senden" }).click();
};

test("a sentence becomes a card, a value in Health, and can be taken back", async ({ member }) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  await say(member, "500 ml getrunken, 7 Stunden geschlafen und weck mich um 6:30");
  const card = member.getByRole("region", { name: "Mira-Vorschlag: Mehrere Einträge" });
  await expect(card.getByRole("checkbox")).toHaveCount(2);
  // Nothing is written before the click.
  const water = () =>
    member.evaluate(() => Object.keys(localStorage).some((key) => key.includes("water")));
  expect(await water()).toBe(false);
  await card.getByRole("checkbox").last().uncheck();
  await card.getByRole("button", { name: "1 speichern" }).click();
  await expect(card.getByRole("status")).toContainText("Gespeichert");
  expect(requests).toHaveLength(0);
  expect(await water()).toBe(true);

  // The chat still knows what was confirmed.
  const chat = await member.evaluate(() => {
    const key = Object.keys(localStorage).find((one) => one.startsWith("alo-workspace:v2"))!;
    const rows = JSON.parse(localStorage.getItem(key)!) as { id: string; body: unknown }[];
    return rows.find((row) => JSON.stringify(row.body).includes("weck mich"))!.id.slice(5);
  });
  const reopen = async () => {
    await open(member, "/ai");
    await member.evaluate((id) => {
      sessionStorage.setItem("alo-open-mira", id);
      window.dispatchEvent(new Event("alo-remote-applied"));
    }, chat);
  };
  await reopen();
  await expect(card.getByRole("button", { name: "Rückgängig" })).toBeVisible();
  await open(member, "/health");
  await expect(member.getByText("2.000 ml bis zum Tagesziel")).toBeAttached();
  await reopen();
  await card.getByRole("button", { name: "Rückgängig" }).click();
  await expect(card.getByRole("status")).toContainText("wie vorher");
  await expect(card.getByRole("button", { name: /speichern/ })).toBeVisible();
  expect(await problems(member)).toEqual([]);
});

test("a spoken plan opens the training with its sets and pause", async ({ member }) => {
  await open(member, "/ai");
  await say(member, "3 × 15 Liegestütze, 60 Sekunden Pause");
  await member.getByRole("link", { name: "Training öffnen" }).click();
  await expect(member).toHaveURL(/workout\/pushup.*sets=3.*reps=15.*rest_s=60/);
});

test("the slash opens her skills by keyboard and puts the cursor in place", async ({ member }) => {
  await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  await field.pressSequentially("/w");
  const skills = member.getByRole("listbox", { name: "Was Mira kann" });
  await expect(skills.getByRole("option", { selected: true })).toContainText("Wecker");
  await field.press("ArrowDown");
  await expect(skills.getByRole("option", { selected: true })).toContainText("Wasser");
  await field.press("Escape");
  await expect(skills).toHaveCount(0);
  await field.press("e");
  await field.press("Enter");
  await field.pressSequentially("7:15");
  await expect(field).toHaveValue("Weck mich um 7:15");
  expect(await problems(member)).toEqual([]);
});

test("changing a slash query never reuses a previous keyboard selection", async ({ member }) => {
  await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  const skills = member.getByRole("listbox", { name: "Was Mira kann" });
  const selected = skills.getByRole("option", { selected: true });
  await field.pressSequentially("/w");
  await expect(selected).toContainText("Wecker");
  await field.press("ArrowDown");
  await expect(selected).toContainText("Wasser");
  // Returning to a query is a fresh list, not the selection from its previous visit.
  await field.press("Backspace");
  await expect(selected).toContainText("Aufgabe");
  await field.press("w");
  await expect(selected).toContainText("Wecker");
  await field.press("ArrowDown");
  await expect(selected).toContainText("Wasser");
  // Press Enter as soon as the text changes, without waiting for the menu to settle.
  await field.press("e");
  await field.press("Enter");
  await field.pressSequentially("6:30");
  await expect(field).toHaveValue("Weck mich um 6:30");
});

test("marked words and the page's own questions reach Mira unsent", async ({ member }) => {
  const requests = await fillMira(member);
  await open(member, "/health");
  await member.getByRole("button", { name: "Mira zu dieser Seite fragen" }).click();
  await member.getByRole("button", { name: "500 ml getrunken" }).click();
  await expect(member.getByRole("textbox", { name: "Nachricht an Mira in Nexus" })).toHaveValue(
    "500 ml getrunken",
  );
  await member.keyboard.press("Escape");
  await member.getByRole("heading", { name: "Wie geht es dir heute?" }).click({ clickCount: 3 });
  await member.getByRole("button", { name: "Mira fragen", exact: true }).click();
  await expect(member.getByRole("textbox", { name: "Deine Frage an Mira" })).toHaveValue(
    /„Wie geht es dir heute\?“/,
  );
  expect(requests).toHaveLength(0);
});

test("a fresh personal entry is saved without a second click and never replays on reload", async ({
  member,
}) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  await say(member, "Aufgabe: Brot kaufen");
  await expect(
    member.getByText("Gespeichert: Aufgabe: Brot kaufen.", { exact: false }),
  ).toBeVisible();
  await expect(member.getByRole("button", { name: "Aufgabe speichern" })).toHaveCount(0);
  const count = () =>
    member.evaluate(() => {
      const key = Object.keys(localStorage).find((one) => one.startsWith("alo-workspace:v2"))!;
      const rows = JSON.parse(localStorage.getItem(key)!) as {
        kind: string;
        body: { title?: string };
      }[];
      return rows.filter((row) => row.kind === "task" && row.body.title === "Brot kaufen").length;
    });
  expect(await count()).toBe(1);
  const chat = await member.evaluate(() => {
    const key = Object.keys(localStorage).find((one) => one.startsWith("alo-workspace:v2"))!;
    const rows = JSON.parse(localStorage.getItem(key)!) as {
      id: string;
      kind: string;
      body: unknown;
    }[];
    return rows
      .find((row) => row.kind === "mira" && JSON.stringify(row.body).includes("Brot kaufen"))
      ?.id.slice(5);
  });
  expect(chat).toBeTruthy();
  await open(member, "/ai");
  await member.evaluate((id) => {
    sessionStorage.setItem("alo-open-mira", id!);
    window.dispatchEvent(new Event("alo-remote-applied"));
  }, chat);
  await expect(
    member.getByText("Gespeichert: Aufgabe: Brot kaufen.", { exact: false }),
  ).toBeVisible();
  expect(await count()).toBe(1);
  expect(requests).toHaveLength(0);
  expect(await problems(member)).toEqual([]);
});
