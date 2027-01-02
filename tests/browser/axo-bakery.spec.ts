import { open } from "./checks";
import { expect, test } from "./fixtures";

test("Axo Bakery links are visible and point only to its official destinations", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await open(page, "/games");
  const section = page.getByRole("region", { name: "Axo Bakery" });
  await expect(section.getByRole("heading", { name: "Axo Bakery" })).toBeVisible();
  await expect(section.getByText("@axoworldstudios", { exact: true })).toBeVisible();
  const links = section.getByRole("link");
  await expect(links).toHaveCount(3);
  const expected = [
    [
      /Auf Roblox spielen/,
      "https://www.roblox.com/share?code=72f0d876d56f68439dd92f934be245af&type=ExperienceDetails&stamp=1798625444537",
    ],
    [/TikTok/, "https://www.tiktok.com/@axo.bakery"],
    [/YouTube/, "https://www.youtube.com/channel/UCmETUnxUnlkEPsSD-W1qkrA"],
  ] as const;
  for (const [name, href] of expected) {
    const link = section.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(link).toBeVisible();
  }
  for (const width of [320, 390, 1280, 1920]) {
    await page.setViewportSize({ width, height: 700 });
    await expect(section).toBeVisible();
    await expect
      .poll(() =>
        section.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return (
            rect.left >= 0 &&
            rect.right <= window.innerWidth + 1 &&
            element.scrollWidth <= element.clientWidth + 1
          );
        }),
      )
      .toBe(true);
    if (width >= 1200) {
      const row = await links.evaluateAll((items) =>
        items.map((item) => {
          const box = item.getBoundingClientRect();
          return { left: box.left, top: box.top, width: box.width / window.innerWidth };
        }),
      );
      expect(row.every((box) => box.width < 0.62)).toBe(true);
      expect(new Set(row.map((box) => box.left)).size).toBe(3);
      expect(new Set(row.map((box) => box.top)).size).toBe(1);
    }
  }
  await page.getByRole("button", { name: "Favoriten", exact: true }).click();
  await expect(section.getByRole("link", { name: /Auf Roblox spielen/ })).toBeVisible();
});
