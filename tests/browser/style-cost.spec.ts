import { expect, test } from "./fixtures";

type TraceEvent = { name: string; ph: string; args?: { elementCount?: number } };

// A rule such as `body:has(.x) .y > *` makes the browser style the whole page anew whenever
// any text changes. Then typing and scrolling stutter on a phone, the more the longer the page.
test("a small change does not style the whole page anew", async ({ member: page, browser }) => {
  for (const path of ["/training", "/games", "/marketplace", "/battle", "/profile", "/ai"]) {
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Running animations are styled anew as well and would blur the count.
    await page.addStyleTag({ content: "*, ::before, ::after { animation: none !important }" });
    const probe = await page.evaluateHandle(() => {
      const element = document.createElement("span");
      element.textContent = "0";
      document.querySelector("main div, main section")!.append(element);
      return element;
    });
    await browser.startTracing(page, { categories: ["devtools.timeline"] });
    const elements = await probe.evaluate((element) => {
      for (let step = 1; step <= 5; step++) {
        element.textContent = `${step}`;
        document.body.getBoundingClientRect();
      }
      return document.querySelectorAll("body *").length;
    });
    const trace = JSON.parse((await browser.stopTracing()).toString()) as {
      traceEvents: TraceEvent[];
    };
    const styled = trace.traceEvents
      .filter((event) => event.name === "UpdateLayoutTree" && event.ph === "X")
      .map((event) => event.args?.elementCount ?? 0)
      .sort((a, b) => a - b);
    expect(styled.length, path).toBeGreaterThanOrEqual(5);
    const usual = styled[Math.floor(styled.length / 2)];
    expect(usual / elements, `${path}: ${usual} of ${elements} elements`).toBeLessThan(0.2);
  }
});
