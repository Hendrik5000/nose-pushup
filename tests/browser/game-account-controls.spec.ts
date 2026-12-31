import { open } from "./checks";
import { expect, test } from "./fixtures";
test("game hints remain independent and device graphics stay available at 320px", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const route = "/settings/apps/games?from=%2Fsettings%2Fapps&game=neonhain-city-drive";
  await open(page, route);
  const hints = page.getByRole("switch", { name: /Steuerungshinweise/ });
  const motion = page.getByRole("switch", { name: /Menübewegungen reduzieren/ });
  const quality = page.getByRole("combobox", { name: /Grafikqualität/ });
  const steering = page.getByRole("combobox", { name: /Lenkung/ });
  await expect(hints).toHaveAttribute("aria-checked", "true");
  await hints.click();
  await motion.click();
  await quality.selectOption("0.6");
  await steering.selectOption("direct");
  await expect(
    page.getByText("Grafikqualität und Lenkung bleiben auf diesem Gerät", { exact: false }),
  ).toBeVisible();
  await open(page, route);
  await expect(hints).toHaveAttribute("aria-checked", "false");
  await expect(motion).toHaveAttribute("aria-checked", "true");
  await expect(quality).toHaveValue("0.6");
  await expect(steering).toHaveValue("direct");
  await open(page, "/settings/apps/games?from=%2Fsettings%2Fapps&game=chess");
  await expect(page.getByRole("switch", { name: /Steuerungshinweise/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByRole("switch", { name: /Menübewegungen reduzieren/ })).toHaveAttribute(
    "aria-checked",
    "false",
  );
});
