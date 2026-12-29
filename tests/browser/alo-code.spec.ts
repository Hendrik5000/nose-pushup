import type { Page } from "@playwright/test";
import { open, problems } from "./checks";
import { expect, test } from "./fixtures";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

/** OmniRoute and GitHub, both made up. Returns what the page asked GitHub to change. */
async function services(page: Page) {
  const writes: string[] = [];
  let asked = 0;
  await page.route("https://omni.test/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.headers().authorization !== "Bearer omni-key")
      return route.fulfill({ status: 401, headers, json: {} });
    if (request.url().endsWith("/v1/models"))
      return route.fulfill({
        headers,
        json: {
          data: [{ id: "openrouter/openrouter/free" }, { id: "auto" }, { id: "test/model" }],
        },
      });
    expect(request.postDataJSON().model).toBe("openrouter/openrouter/free");
    const tool = (name: string, args: object) => ({
      content: null,
      tool_calls: [
        { id: `c${asked}`, type: "function", function: { name, arguments: JSON.stringify(args) } },
      ],
    });
    const message = [
      tool("read_file", { path: "src/hallo.ts" }),
      tool("edit_file", { path: "src/hallo.ts", old_text: "Hallo", new_text: "Guten Tag" }),
      { content: "Die Begrüßung ist geändert." },
    ][asked++];
    return route.fulfill({
      headers,
      json: { choices: [{ message, finish_reason: "stop" }], usage: { total_tokens: 100 } },
    });
  });
  await page.route("https://api.github.com/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/repos/alex/app", "");
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.method() !== "GET") writes.push(`${request.method()} ${path}`);
    const json =
      path === ""
        ? { default_branch: "main", full_name: "alex/app" }
        : path === "/git/trees/base"
          ? { tree: [{ path: "src/hallo.ts", type: "blob", mode: "100644", size: 20, sha: "f1" }] }
          : path === "/git/blobs/f1"
            ? { content: Buffer.from('export const text = "Hallo";\n').toString("base64") }
            : path === "/pulls"
              ? { html_url: "https://github.com/alex/app/pull/7" }
              : { sha: "base", tree: { sha: "tree" } };
    return route.fulfill({ headers, json });
  });
  return writes;
}

async function connect(page: Page, key: string) {
  await page.getByLabel("Adresse").fill("https://omni.test");
  await page.getByLabel("OmniRoute-API-Key").fill(key);
  await page.getByLabel("Repository", { exact: true }).fill("alex/app");
  await page.getByLabel("GitHub-Token").fill("gh-token");
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
}

for (const scheme of ["light", "dark"] as const)
  test(`Alo Code changes a file and opens a pull request after a click (${scheme})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({ width: scheme === "light" ? 320 : 390, height: 844 });
    const writes = await services(page);
    await open(page, "/alo-code");

    await connect(page, "falsch");
    await expect(page.getByRole("alert")).toContainText("API-Key abgelehnt");
    await connect(page, "omni-key");
    await expect(page.getByRole("heading", { name: "alex/app" })).toBeVisible();

    await page.getByLabel("Was soll Alo Code machen?").fill("Begrüße höflicher");
    await expect(page.getByRole("button", { name: "Auftrag starten" })).toBeDisabled();
    await page.getByRole("checkbox", { name: /Ich erlaube die Dateiübertragung/ }).check();
    await page.getByRole("button", { name: "Auftrag starten" }).click();
    await expect(page.getByText("Die Begrüßung ist geändert.")).toBeVisible();
    expect(writes).toEqual([]);

    await page.getByText("src/hallo.ts +1 −1").click();
    const diff = page.getByRole("region", { name: "Änderungen in src/hallo.ts" });
    await expect(diff).toContainText('+ export const text = "Guten Tag";');
    expect(await problems(page)).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
    if (process.env.ALO_SHOTS)
      await page.screenshot({
        path: `${process.env.ALO_SHOTS}/work-${scheme}.png`,
        fullPage: true,
      });

    // Another Alo area in between does not end the session.
    await page.evaluate(() => history.pushState({}, "", "/mira-devices"));
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent("popstate")));
    await expect(page.getByRole("heading", { name: "alex/app" })).toBeHidden();
    await page.goBack();
    await expect(page.getByRole("heading", { name: "alex/app" })).toBeVisible();

    await page.getByRole("button", { name: "Pull Request erstellen" }).click();
    await expect(page.getByRole("link", { name: "Pull Request öffnen" })).toHaveAttribute(
      "href",
      "https://github.com/alex/app/pull/7",
    );
    expect(writes).toEqual([
      "POST /git/trees",
      "POST /git/commits",
      "POST /git/refs",
      "POST /pulls",
    ]);
    const stored = await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    );
    expect(stored).not.toMatch(/omni-key|gh-token/);
  });
