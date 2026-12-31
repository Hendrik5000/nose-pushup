import { problems } from "./checks";
import { expect, test } from "./fixtures";

test("reusing the axe library still evaluates accessibility again after every interaction", async ({
  guest: page,
}) => {
  await page.setContent(
    '<html lang="en"><head><title>Test</title></head><body><main><h1>Test</h1><button id="action"></button></main></body></html>',
  );
  const before = await problems(page);
  expect(before.some((message) => message.startsWith("button-name:"))).toBe(true);
  await page.locator("#action").evaluate((element) => {
    element.textContent = "Named button";
  });
  const corrected = await problems(page);
  expect(corrected.some((message) => message.startsWith("button-name:"))).toBe(false);
  await page.locator("#action").evaluate((element) => {
    element.textContent = "";
  });
  const later = await problems(page);
  expect(later.some((message) => message.startsWith("button-name:"))).toBe(true);
});
