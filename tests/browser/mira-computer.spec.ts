import { open } from "./checks";
import { expect, test } from "./fixtures";

test("Mira's real computer inspector is reachable without an active task", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await open(page, "/mira-agent");
  await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
  await page.getByRole("button", { name: "Arbeitscomputer" }).click();
  const computer = page.getByRole("dialog", { name: "Miras Arbeitscomputer" });
  await expect(computer).toBeVisible();
  await expect(
    computer.getByText("Mira hat noch keinen Arbeitsauftrag im Computer."),
  ).toBeVisible();
  await expect(computer.getByRole("button", { name: "Als Text speichern" })).toHaveCount(0);
  await computer.getByRole("button", { name: "Schließen" }).click();
  await expect(computer).not.toBeVisible();
});
