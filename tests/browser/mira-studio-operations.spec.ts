import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";
import { fillMira } from "./filled-mira";
import { open } from "./checks";

test("Mira's scoped text operation really creates and edits a visible private Studio entry", async ({
  member: page,
}) => {
  (await fillAccount(page)).postfach_items = [];
  await page.goto("/tools");
  await expect(page.getByRole("heading", { name: "Werkzeuge", exact: true })).toBeVisible();
  const result = await page.evaluate(async () => {
    const from = (path: string) => import(/* @vite-ignore */ path);
    const store = await from("/src/lib/alo-store.ts");
    const operations = await from("/src/lib/mira-studio-operations.ts");
    const scope = { owner: store.getAloOwner(), epoch: store.getAloOwnerEpoch() };
    const first = operations.parseMiraStudioTextCommand(
      "Erstelle Vorlage: Mira-Test | Alter Inhalt",
    );
    const created = await operations.executeMiraStudioTextCommand(first, scope);
    const second = operations.parseMiraStudioTextCommand(
      "Bearbeite Vorlage: Mira-Test | Neuer Inhalt",
    );
    const updated = await operations.executeMiraStudioTextCommand(second, scope);
    let rejected = false;
    try {
      await operations.executeMiraStudioTextCommand(second, { ...scope, owner: "other-account" });
    } catch {
      rejected = true;
    }
    return {
      same: created.id === updated.id,
      changed: created.version !== updated.version,
      rejected,
    };
  });
  expect(result).toEqual({ same: true, changed: true, rejected: true });
  await page.getByRole("button", { name: "Mira Prompt-Regal öffnen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mira-Test", exact: true })).toBeVisible();
  await expect(page.getByText("Neuer Inhalt", { exact: true })).toBeVisible();
  await expect(page.getByText("Alter Inhalt", { exact: true })).toHaveCount(0);
});

test("Mira directly saves and edits a prompt, not just opens the tool", async ({ member }) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  const input = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  await input.fill("Erstelle Vorlage: Merken | Alter Text");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(member.getByText("Gespeichert: „Merken“", { exact: false }).first()).toBeVisible();
  await input.fill("Bearbeite Vorlage: Merken | Neuer Text");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(member.getByText("Bearbeitet: „Merken“", { exact: false }).first()).toBeVisible();
  await open(member, "/tools?studio=prompts");
  await expect(member.getByRole("heading", { name: "Merken", exact: true })).toBeVisible();
  await expect(member.getByText("Neuer Text", { exact: true })).toBeVisible();
  await expect(member.getByText("Alter Text", { exact: true })).toHaveCount(0);
  expect(requests).toHaveLength(0);
});
