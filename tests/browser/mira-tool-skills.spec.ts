import { open } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

test("Mira opens tools, workspace and studios without a provider", async ({ member }) => {
  const requests = await fillMira(member);
  await member.setViewportSize({ width: 390, height: 780 });
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  const skills = member.getByRole("listbox", { name: "Was Mira kann" });
  await field.fill("/werkzeug Maximalkraft");
  await skills.getByRole("option", { name: /^Maximalkraft/ }).click();
  const max = member.getByRole("dialog", { name: "Maximalkraft" });
  await expect(max).toBeVisible();
  expect(new URL(member.url()).pathname).toBe("/ai");
  await max.getByRole("button", { name: "Schließen" }).click();
  await expect(max).toHaveCount(0);

  await field.fill("/werkzeug Sammlungen");
  await skills.getByRole("option", { name: /^Sammlungen/ }).click();
  const collections = member.getByRole("dialog", { name: "Sammlungen" });
  await expect(collections).toBeVisible();
  await collections.getByRole("button", { name: "Schließen" }).click();
  await expect(collections).toHaveCount(0);

  await field.fill("/pdf");
  await skills.getByRole("option", { name: /^PDF-Studio/ }).click();
  await expect(member).toHaveURL(/\/tools\?studio=pdf/);
  await expect(
    member.getByRole("heading", { name: "PDF-Studio", exact: true, level: 1 }),
  ).toBeVisible();
  expect(requests).toHaveLength(0);
});

test("a natural Mira request opens a real workspace or studio without AI", async ({ member }) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  await field.fill("Öffne Sammlungen");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  const card = member.getByRole("region", { name: "Mira-Vorschlag: Werkzeug" }).last();
  const dialog = member.getByRole("dialog", { name: "Sammlungen" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Schließen" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card).toContainText("Sammlungen");

  await field.fill("Öffne PDF-Studio");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(member).toHaveURL(/\/tools\?studio=pdf/);
  await expect(
    member.getByRole("heading", { name: "PDF-Studio", exact: true, level: 1 }),
  ).toBeVisible();
  expect(requests).toHaveLength(0);
});
