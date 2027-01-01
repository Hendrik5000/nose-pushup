import { open } from "./checks";
import { fillMira } from "./filled-mira";
import { expect, test } from "./fixtures";

test("Mira actually calculates and scales locally, with no paid or free provider call", async ({
  member,
}) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  const ask = async (value: string) => {
    await field.fill(value);
    await member.getByRole("button", { name: "Nachricht senden" }).click();
  };
  await ask("Berechne 17 * 24");
  await expect(member.getByText("Ergebnis: 408.", { exact: false }).first()).toBeVisible();
  await ask("2,5 km in m");
  await expect(member.getByText("Ergebnis: 2500 m.", { exact: false }).first()).toBeVisible();
  await ask("1RM 100 kg x 5");
  await expect(
    member.getByText("Geschätztes 1RM: 116,67 kg.", { exact: false }).first(),
  ).toBeVisible();
  expect(requests).toHaveLength(0);
});

test("Mira runs Zwischenablage formatting without opening it or calling AI", async ({ member }) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  await field.fill("Doppelte Zeilen entfernen:\nApfel\nBirne\nApfel");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(
    member.getByText("Doppelte Zeilen entfernen: lokal bearbeitet.", { exact: false }).first(),
  ).toBeVisible();
  await expect(member.locator("pre").last()).toHaveText("Apfel\nBirne");
  expect(new URL(member.url()).pathname).toBe("/ai");
  expect(requests).toHaveLength(0);
  await open(member, "/tools?studio=clip");
  const source = member.getByLabel("Text einfügen");
  await source.fill("Apfel\nBirne\nApfel");
  await member.getByRole("button", { name: "Doppelte Zeilen entfernen" }).click();
  await expect(source).toHaveValue("Apfel\nBirne");
  expect(requests).toHaveLength(0);
});

test("Mira evaluates explicitly supplied Lauf und Kraft times without starting or saving a race", async ({
  member,
}) => {
  const requests = await fillMira(member);
  await open(member, "/ai");
  const field = member.getByRole("textbox", { name: "Deine Frage an Mira" });
  await field.fill("Lauf und Kraft auswerten: ohne Geräte | 2:00, 0:45, 2:02");
  await member.getByRole("button", { name: "Nachricht senden" }).click();
  await expect(
    member.getByText("3 von 16 Abschnitte angegeben.", { exact: false }).first(),
  ).toBeVisible();
  await expect(
    member.getByText("Summe der angegebenen Zeiten: 4:47.", { exact: false }).first(),
  ).toBeVisible();
  await expect(
    member.getByText("Laufen: 4:02. Stationen: 0:45.", { exact: false }).first(),
  ).toBeVisible();
  await expect(
    member
      .getByText("Keine Stoppuhr gestartet, nichts gespeichert, keine XP.", { exact: false })
      .first(),
  ).toBeVisible();
  expect(new URL(member.url()).pathname).toBe("/ai");
  expect(requests).toHaveLength(0);
});
