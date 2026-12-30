import { open } from "./checks";
import { expect, test } from "./fixtures";

test("widget pages are arranged where the overview is arranged", async ({ member: page }) => {
  await open(page, "/dashboard");
  const pages = page.getByRole("region", { name: "Widget-Seiten" });
  const tab = page
    .getByLabel("Persönliche Widget-Seiten")
    .getByRole("button", { name: "Schule", exact: true });
  await expect(page.getByRole("button", { name: "Übersicht anpassen" })).toBeVisible();
  await expect(pages).toHaveCount(0);

  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  await pages.getByLabel("Name der Widget-Seite").fill("Schule");
  await pages.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(tab).toBeVisible();

  // The switch replaces the grid; the page keeps being arranged and the focus stays.
  const separate = pages.getByRole("checkbox", { name: /Getrennte Widget-Anordnung/ });
  await separate.press("Space");
  await expect(separate).toBeChecked();
  await expect(separate).toBeFocused();

  await page.getByRole("button", { name: "Fertig", exact: true }).click();
  await expect(pages).toHaveCount(0);
  await tab.click();
  await expect(tab).toHaveAttribute("aria-pressed", "true");

  const stack = page.getByRole("button", { name: "Als Stapel anzeigen" });
  await stack.click();
  await expect(page.getByRole("button", { name: "Alle Widgets anzeigen" })).toBeVisible();
});

test("Alo Spaces create a tailored page without resetting the existing overview", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/dashboard");
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  const panel = page.getByRole("region", { name: "Widget-Seiten" });
  await expect(panel.getByRole("heading", { name: "Alo Spaces" })).toBeVisible();
  await panel.getByRole("button", { name: /School Space/ }).click();
  const school = page.getByRole("button", { name: "School Space", exact: true });
  await expect(school).toHaveAttribute("aria-pressed", "true");
  await expect(panel.getByRole("button", { name: /School Space/ })).toBeDisabled();

  await page.getByRole("button", { name: "Fertig", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Stundenplan", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aufgaben", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Wochenblick", exact: true })).toBeVisible();
  await page.reload();
  await expect(school).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { name: "Stundenplan", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Meine Übersicht", exact: true }).click();
  await expect(page.getByRole("button", { name: "Meine Übersicht", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(school).toHaveAttribute("aria-pressed", "false");
});

test("a Space shortcut opens the same arrangement as its existing template page", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/dashboard");
  await page.getByRole("button", { name: "Übersicht anpassen" }).click();
  const panel = page.getByRole("region", { name: "Widget-Seiten" });
  await panel.getByRole("button", { name: /School Space/ }).click();
  await page.getByRole("button", { name: "Stundenplan entfernen", exact: true }).click();
  await page.getByRole("button", { name: "Fertig", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Stundenplan", exact: true })).toHaveCount(0);
  await page
    .getByRole("group", { name: "Space auswählen" })
    .getByRole("button", { name: "Space Schule", exact: true })
    .click();
  await expect(page.getByText("Stundenplan und Aufgaben zuerst")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Stundenplan", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Aufgaben", exact: true })).toBeVisible();
});
