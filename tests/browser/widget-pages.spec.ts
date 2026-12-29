import { open } from "./checks";
import { expect, test } from "./fixtures";

test("widget pages are arranged where the overview is arranged", async ({ member: page }) => {
  await open(page, "/dashboard");
  const pages = page.getByRole("region", { name: "Widget-Seiten" });
  const tab = page.getByRole("button", { name: "Schule", exact: true });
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
