import { open } from "./checks";
import { expect, test } from "./fixtures";

test("Berlin New Year event on Mira counts down, celebrates and can be dismissed", async ({
  member,
}) => {
  await member.setViewportSize({ width: 390, height: 780 });
  await member.clock.setFixedTime(new Date("2026-12-31T23:59:50+01:00"));
  await open(member, "/ai");
  const event = member.getByRole("complementary", { name: "Alo Silvester 2027" });
  await expect(event).toContainText("00:10");
  await expect(event).toContainText("Gemeinsam ins neue Jahr");
  await member.clock.setFixedTime(new Date("2027-01-01T00:00:00+01:00"));
  await expect(event).toContainText("Frohes neues Jahr!");
  await expect(event).toContainText("2027");
  await event.getByRole("button", { name: "Silvester-Hinweis schließen" }).click();
  await expect(event).toHaveCount(0);
});
