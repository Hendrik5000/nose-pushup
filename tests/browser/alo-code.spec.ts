import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fromJSON, type SerovalJSON } from "seroval";
import { open, problems } from "./checks";
import { connectMira } from "./filled-mira";
import { expect, test } from "./fixtures";
import { answerWork } from "./mira-work";

const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
};

const formattedAnswer = [
  "### Ergebnis",
  "",
  "Die **Begrüßung** ist geändert.",
  "* Datei: `src/hallo.ts`",
  "* PR #7",
  "",
  "```ts",
  'const text = "#7";',
  "```",
].join("\n");

async function expectFormattedResult(page: Page) {
  const result = page.getByRole("region", { name: "Ergebnis", exact: true });
  await expect(result.getByRole("heading", { name: "Ergebnis" })).toBeVisible();
  await expect(result.locator("strong", { hasText: "Begrüßung" })).toBeVisible();
  await expect(
    result.getByRole("listitem").filter({ hasText: "Datei: src/hallo.ts" }),
  ).toBeVisible();
  await expect(result.getByRole("listitem").filter({ hasText: "PR #7" })).toBeVisible();
  await expect(result.getByLabel("Codeblock 1", { exact: true })).toContainText(
    'const text = "#7";',
  );
  await expect(result).not.toContainText("### Ergebnis");
  await expect(result).not.toContainText("**Begrüßung**");
}

const ended = (conclusion: string) => ({ status: "completed", conclusion });

async function shot(page: Page, name: string) {
  if (process.env.ALO_SHOTS)
    await page.screenshot({
      path: `${process.env.ALO_SHOTS}/${name}.png`,
      fullPage: true,
    });
}
async function fits(page: Page) {
  expect(await problems(page)).toEqual([]);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
}

/** OmniRoute and GitHub, both made up. Returns what the page asked GitHub to change. */
async function services(page: Page, interrupt = false) {
  const writes: string[] = [];
  const bodies: Array<{
    model: string;
    reasoning_effort?: string;
    messages: unknown[];
  }> = [];
  let asked = 0;
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: { operation?: string };
      });
    if (!sent || sent.data?.operation !== "alo-code-github-status") return route.fallback();
    return route.fulfill({
      json: { result: { available: true, connection: null }, context: {} },
    });
  });
  await page.route("https://omni.test/**", (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.headers().authorization !== "Bearer omni-key")
      return route.fulfill({ status: 401, headers, json: {} });
    if (request.url().endsWith("/v1/models"))
      return route.fulfill({
        headers,
        json: {
          data: [{ id: "openrouter/openrouter/free" }, { id: "auto" }, { id: "test/gpt-9" }],
        },
      });
    const tool = (name: string, args: object) => ({
      content: null,
      tool_calls: [
        {
          id: `c${asked}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        },
      ],
    });
    if (interrupt && asked === 2) {
      asked++;
      bodies.push(request.postDataJSON());
      return route.fulfill({ status: 429, headers, json: {} });
    }
    const message = [
      tool("read_file", { path: "src/hallo.ts" }),
      tool("edit_file", {
        path: "src/hallo.ts",
        old_text: "Hallo",
        new_text: "Guten Tag",
      }),
      { content: formattedAnswer },
      tool("edit_file", {
        path: "src/hallo.ts",
        old_text: "Tag",
        new_text: "Morgen",
      }),
      { content: "Der Test passt wieder." },
    ][asked++];
    bodies.push(request.postDataJSON());
    return route.fulfill({
      headers,
      json: {
        choices: [{ message, finish_reason: "stop" }],
        usage: { total_tokens: 100 },
      },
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
          ? {
              tree: [
                {
                  path: "src/hallo.ts",
                  type: "blob",
                  mode: "100644",
                  size: 20,
                  sha: "f1",
                },
              ],
            }
          : path === "/git/blobs/f1"
            ? {
                content: Buffer.from('export const text = "Hallo";\n').toString("base64"),
              }
            : path === "/pulls"
              ? { html_url: "https://github.com/alex/app/pull/7" }
              : path === "/actions/runs"
                ? {
                    workflow_runs: [{ id: 1, status: "completed", conclusion: "failure" }],
                  }
                : path === "/actions/runs/1/jobs"
                  ? {
                      jobs: [
                        {
                          id: 4,
                          name: "Format",
                          ...ended("success"),
                          steps: [],
                        },
                        {
                          id: 5,
                          name: "Tests",
                          ...ended("failure"),
                          steps: [{ name: "npm test", conclusion: "failure" }],
                        },
                      ],
                    }
                  : { sha: "base", tree: { sha: "tree" } };
    if (path === "/actions/jobs/5/logs")
      return route.fulfill({
        headers,
        body: "AssertionError: Guten Morgen erwartet",
      });
    return route.fulfill({ headers, json });
  });
  return { writes, bodies };
}

/** Connected once in the settings, talked to in the chat. */
const toSettings = (page: Page) =>
  page.getByRole("link", { name: "Einstellungen von Alo Code öffnen" }).click();

async function connect(page: Page, key: string) {
  await page.getByRole("radio", { name: /Mit eigenem OmniRoute/ }).check();
  await page.getByLabel("Adresse").fill("https://omni.test");
  await page.getByLabel("OmniRoute-API-Key").fill(key);
  await page.getByLabel("Repository", { exact: true }).fill("alex/app");
  await page.getByLabel("GitHub-Token", { exact: true }).fill("gh-token");
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
}

for (const scheme of ["light", "dark"] as const)
  test(`Alo Code changes a file and opens a pull request after a click (${scheme})`, async ({
    member: page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    await page.addInitScript((mode) => localStorage.setItem("alo-theme-mode", mode), scheme);
    await page.setViewportSize({
      width: scheme === "light" ? 320 : 390,
      height: 844,
    });
    const { writes, bodies } = await services(page);
    // The task starts in Mira's field and waits here until everything is connected.
    await open(page, "/ai");
    const field = page.getByLabel("Deine Frage an Mira");
    await field.fill("/cod");
    await page.getByRole("option", { name: /^Code/ }).click();
    await expect(field).toHaveValue("/code ");
    await field.pressSequentially("Begrüße höflicher");
    await page.getByRole("button", { name: "Nachricht senden" }).click();
    await expect(page).toHaveURL(/\/alo-code$/);
    const task = page.getByLabel("Was soll Alo Code machen?");
    await expect(task).toHaveValue("Begrüße höflicher");
    const start = page.getByRole("button", { name: "Auftrag starten" });
    await expect(start).toBeDisabled();
    await fits(page);
    await shot(page, `code-empty-${scheme}`);

    await page.getByRole("link", { name: "Repository verbinden" }).click();
    await expect(page.getByText("Dein Auftrag wartet im Chat")).toBeVisible();
    await connect(page, "falsch");
    await expect(page.getByRole("alert")).toContainText("API-Key abgelehnt");
    await connect(page, "omni-key");
    await expect(page.getByRole("heading", { name: "alex/app" })).toBeVisible();

    await page.getByRole("switch", { name: /Gründlich nachdenken/ }).check();
    const model = page.getByLabel("Modell", { exact: true });
    await expect(model.locator("option")).toHaveText(["openrouter/openrouter/free", "test/gpt-9"]);
    await fits(page);
    await shot(page, `code-connected-${scheme}`);
    await page.getByRole("link", { name: "Zum Chat" }).click();

    // Every task asks before a file leaves, and names where it goes.
    await expect(task).toHaveValue("Begrüße höflicher");
    await start.click();
    const ask = page.getByRole("region", {
      name: "Dateien für diesen Auftrag freigeben?",
    });
    await expect(ask).toContainText("an dein OmniRoute (omni.test)");
    await expect(ask).toContainText("ohne kostenpflichtigen Fallback");
    // A stronger model needs its own consent, which names the model and the number of requests.
    await toSettings(page);
    await model.selectOption("test/gpt-9");
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Zurück zu Alo Code" }).click();
    await expect(ask).toHaveCount(0);

    await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
    await page.getByRole("button", { name: "Skills vorgeben" }).click();
    await page.locator("summary", { hasText: /^Oberfläche/ }).click();
    await page.getByRole("checkbox", { name: "Texte und Sprachen" }).check();
    // One group at a time.
    await page.locator("summary", { hasText: /^Qualität/ }).click();
    await expect(page.getByRole("checkbox", { name: "Texte und Sprachen" })).toBeHidden();
    await expect(page.getByText(/^8 Skills, 1 gewählt$/)).toBeVisible();
    await fits(page);
    await shot(page, `skills-${scheme}`);
    await page.getByRole("button", { name: "Fertig" }).click();
    await expect(page.getByText("Fest gewählt: Texte und Sprachen")).toBeVisible();

    await start.click();
    await expect(ask).toContainText("Mögliche Kosten für test/gpt-9");
    await expect(ask).toContainText("bis zu 25 Anfragen");
    expect(bodies).toEqual([]);
    await fits(page);
    await shot(page, `code-ask-${scheme}`);
    await ask.getByRole("button", { name: "Erlauben und starten" }).click();
    await expectFormattedResult(page);
    const stages = page.getByRole("list", {
      name: "Wie weit die Änderung ist",
    });
    const stage = stages.locator("[aria-current=step]");
    await expect(stage).toContainText("Pull Request");
    expect(writes).toEqual([]);
    expect(bodies[0]).toMatchObject({
      model: "test/gpt-9",
      reasoning_effort: "high",
    });
    expect(JSON.stringify(bodies[0].messages)).toContain("## Texte und Sprachen");
    // Nothing of it stays for the next task: neither the consent nor the skills.
    await expect(ask).toHaveCount(0);
    await expect(page.getByText(/^Fest gewählt/)).toHaveCount(0);

    await page.getByLabel("1 Zeile dazu, 1 Zeile weg").click();
    const diff = page.getByRole("region", {
      name: "Änderungen in src/hallo.ts",
    });
    await expect(diff).toContainText('+ export const text = "Guten Tag";');
    await fits(page);
    await shot(page, `work-${scheme}`);

    // Another Alo area in between does not end the session.
    await page.evaluate(() => history.pushState({}, "", "/mira-devices"));
    await page.evaluate(() => window.dispatchEvent(new PopStateEvent("popstate")));
    await expect(diff).toHaveCount(0);
    await page.goBack();
    await expectFormattedResult(page);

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

    await expect(page.getByRole("heading", { name: "Dein Pull Request ist da" })).toBeVisible();
    await expect(stage).toContainText("Tests");

    // The tests on GitHub failed: the agent gets the message, and the fix is a draft again.
    await page.getByRole("button", { name: "Testergebnisse ansehen" }).click();
    await expect(page.getByText("Fehlgeschlagen: npm test")).toBeVisible();
    expect(await problems(page)).toEqual([]);
    await shot(page, `tests-${scheme}`);
    const repair = page.getByRole("button", { name: "Fehler beheben lassen" });
    await expect(repair).toBeDisabled();
    await page
      .getByRole("region", { name: "Tests auf GitHub" })
      .getByRole("checkbox", { name: /Ich erlaube die Dateiübertragung/ })
      .check();
    const logs = page.getByRole("checkbox", {
      name: /Ich habe die Protokolle/,
    });
    await expect(logs).not.toBeChecked();
    await page.getByText("Prüfprotokolle ansehen").click();
    await expect(page.getByText("AssertionError: Guten Morgen erwartet")).toBeVisible();
    await logs.check();
    await repair.click();
    await expect(page.getByText("Der Test passt wieder.")).toBeVisible();
    expect(JSON.stringify(bodies.at(-2)?.messages)).toContain("Guten Morgen erwartet");
    expect(writes).toHaveLength(4);
    await expect(page.getByRole("button", { name: "Pull Request aktualisieren" })).toBeVisible();

    const stored = await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    );
    expect(stored).not.toMatch(/omni-key|gh-token/);
  });

test("Alo Code works with a normal model of Mira", async ({ member: page }) => {
  const { writes, bodies } = await services(page);
  const work = await answerWork(page, [
    { tool: "read_file", args: { path: "src/hallo.ts" } },
    { text: "Ich habe die Datei gesehen und würde sie nun bearbeiten." },
    {
      tool: "edit_file",
      args: { path: "src/hallo.ts", old_text: "Hallo", new_text: "Guten Tag" },
    },
    { text: formattedAnswer },
  ]);
  await open(page, "/alo-code");
  await connectMira(page);
  await toSettings(page);
  await expect(page.getByRole("radio", { name: /Mit Mira/ })).toBeChecked();
  await expect(page.getByLabel("Adresse")).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
  await shot(page, `code-setup`);
  await page.getByLabel("Repository", { exact: true }).fill("https://github.com/alex/app");
  const token = page.getByRole("link", { name: "Token bei GitHub erstellen" });
  await expect(token).toHaveAttribute("href", /contents=write.*expires_in=30&target_name=alex$/);
  await page.getByLabel("GitHub-Token", { exact: true }).fill("gh-token");
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await expect(page.getByText(/KI über Mira/)).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Alo Code" }).getByText("Verbunden mit alex/app"),
  ).toBeVisible();
  await page.getByRole("link", { name: "Zum Chat" }).click();
  await page.getByLabel("Was soll Alo Code machen?").fill("Begrüße höflicher");
  expect(await problems(page)).toEqual([]);
  await shot(page, `code-mira`);
  work.hold(3);
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  await page.getByRole("button", { name: "Erlauben und starten" }).click();
  // The changed file is there to see while Alo Code is still working.
  const now = page.getByRole("region", { name: "Alo Code arbeitet" });
  await expect(
    now.getByRole("listitem").filter({ hasText: "Geändert: src/hallo.ts" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Anhalten" })).toBeInViewport();
  await expect(page.getByLabel("1 Zeile dazu, 1 Zeile weg")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pull Request erstellen" })).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
  await shot(page, `code-working`);
  work.go();
  await expectFormattedResult(page);
  await expect(now).toHaveCount(0);
  expect(work.requests.map(({ purpose }) => purpose)).toEqual(["code", "code", "code", "code"]);
  expect(work.requests[2].conversation).toContain("Interne Abschlussprüfung");
  await expect(page.getByRole("region", { name: "Ergebnis", exact: true })).not.toContainText(
    "würde sie nun bearbeiten",
  );
  // The token for GitHub stays in the browser, and the own server is not asked at all.
  expect(JSON.stringify(work.requests)).not.toContain("gh-token");
  expect(bodies).toEqual([]);
  expect(writes).toEqual([]);

  // Letting go of the repository asks while a draft would be lost.
  await toSettings(page);
  await page.getByRole("button", { name: "Trennen" }).click();
  await page.getByRole("button", { name: "Entwürfe verwerfen" }).click();
  await expect(
    page.getByRole("dialog", { name: "Alo Code" }).getByText("Noch kein Repository verbunden"),
  ).toBeVisible();
});

test("a provider limit keeps the working draft and requires renewed consent to resume", async ({
  member: page,
}) => {
  const { writes, bodies } = await services(page, true);
  await open(page, "/alo-code");
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  await connect(page, "omni-key");
  await page.getByRole("link", { name: "Zum Chat" }).click();
  await page.getByLabel("Was soll Alo Code machen?").fill("Begrüße höflicher");
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  const ask = page.getByRole("region", {
    name: "Dateien für diesen Auftrag freigeben?",
  });
  await ask.getByRole("button", { name: "Erlauben und starten" }).click();
  await expect(page.getByRole("alert")).toContainText("Kontingent");
  const interrupted = page.getByRole("region", { name: "Auftrag fortsetzen" });
  await expect(interrupted).toContainText("3 von");
  await expect(interrupted).toContainText("Modellschritten versucht");
  await expect(page.getByLabel("1 Zeile dazu, 1 Zeile weg")).toBeVisible();
  expect(bodies).toHaveLength(3);
  expect(writes).toEqual([]);

  await interrupted.getByRole("button", { name: "Auftrag fortsetzen" }).click();
  await expect(page.getByLabel("Nächster Auftrag")).toHaveValue(/^Setze den letzten Auftrag fort/);
  await expect(ask).toContainText("bisherige Arbeitsverlauf");
  expect(bodies).toHaveLength(3);
  await ask.getByRole("button", { name: "Erlauben und starten" }).click();
  await expect(page.getByText("Der Test passt wieder.")).toBeVisible();
  await expect(interrupted).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByLabel("1 Zeile dazu, 1 Zeile weg").click();
  await expect(page.getByRole("region", { name: "Änderungen in src/hallo.ts" })).toContainText(
    '+ export const text = "Guten Morgen";',
  );
  expect(bodies).toHaveLength(5);
  expect(bodies.every((body) => body.model === bodies[0].model)).toBe(true);
  expect(JSON.stringify(bodies[3].messages)).toContain("Begrüße höflicher");
  expect(writes).toEqual([]);
  await fits(page);
});

test("a private draft file restores edits after disconnect without a model call or GitHub push", async ({
  member: page,
}) => {
  const { writes, bodies } = await services(page, true);
  await open(page, "/alo-code");
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  await connect(page, "omni-key");
  await page.getByRole("link", { name: "Zum Chat" }).click();
  await page.getByLabel("Was soll Alo Code machen?").fill("Begrüße höflicher");
  await page.getByRole("button", { name: "Auftrag starten" }).click();
  await page
    .getByRole("region", { name: "Dateien für diesen Auftrag freigeben?" })
    .getByRole("button", { name: "Erlauben und starten" })
    .click();
  await expect(page.getByRole("alert")).toContainText("Kontingent");
  await page.getByRole("button", { name: "Entwurf als Datei sichern" }).click();
  const backupCard = page.getByRole("region", {
    name: "Private Entwurfsdatei",
  });
  await expect(backupCard).toBeVisible();
  const download = page.waitForEvent("download");
  await backupCard.getByRole("button", { name: "Entwurf herunterladen" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("alo-code-alex-app-entwurf.json");
  const buffer = await readFile(await file.path());
  const text = buffer.toString("utf8");
  expect(text).toContain("Guten Tag");
  expect(text).not.toContain("omni-key");
  expect(text).not.toContain("gh-token");
  expect(JSON.parse(text).files).toHaveLength(1);
  await backupCard.getByRole("button", { name: "Schließen" }).click();

  await toSettings(page);
  await page.getByRole("button", { name: "Trennen" }).click();
  await page.getByRole("button", { name: "Entwürfe verwerfen" }).click();
  await connect(page, "omni-key");
  await page.getByRole("link", { name: "Zum Chat" }).click();
  await page.getByLabel("Mehr zum Auftrag", { exact: true }).first().click();
  await page.getByRole("button", { name: "Entwurf sichern / öffnen" }).click();
  await backupCard.getByLabel("Entwurfsdatei auswählen").setInputFiles({
    name: "entwurf.json",
    mimeType: "application/json",
    buffer,
  });
  await expect(backupCard.getByText("src/hallo.ts · geändert")).toBeVisible();
  expect(bodies).toHaveLength(3);
  await backupCard.getByRole("button", { name: "Entwurf übernehmen" }).click();
  await expect(page.getByText("Lokalen Entwurf wiederhergestellt", { exact: true })).toBeVisible();
  await page.getByLabel("1 Zeile dazu, 1 Zeile weg").click();
  await expect(page.getByRole("region", { name: "Änderungen in src/hallo.ts" })).toContainText(
    '+ export const text = "Guten Tag";',
  );
  expect(bodies).toHaveLength(3);
  expect(writes).toEqual([]);
  await fits(page);
});

test("remembered GitHub connection opens on reload without a token prompt, model call or write", async ({
  member: page,
}) => {
  const { writes, bodies } = await services(page);
  let saved: {
    repository: string;
    connectionId: string;
    updatedAt: string;
  } | null = null;
  let saves = 0,
    deletes = 0;
  let statusUnavailable = false;
  let repositoryUnavailable = false;
  const requests: string[] = [];
  const id = "00000000-0000-4000-8000-000000000001";
  const token = "github_pat_AAAAAAAAAAAAAAAAAAAAAAAAA";
  const head = "a".repeat(40);
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: {
          operation?: string;
          repository?: string;
          token?: string;
          connectionId?: string;
          consent?: boolean;
          path?: string;
          method?: string;
        };
      });
    const data = sent && sent.data;
    const respond = (result: unknown) => route.fulfill({ json: { result, context: {} } });
    if (!data?.operation?.startsWith("alo-code-github-")) return route.fallback();
    if (data.operation === "alo-code-github-status")
      return respond(
        statusUnavailable
          ? { available: false, connection: null }
          : { available: true, connection: saved },
      );
    if (data.operation === "alo-code-github-save") {
      expect(data.token).toBe(token);
      expect(data.consent).toBe(true);
      expect(data.repository).toBe("alex/app");
      expect(data.connectionId).toBeNull();
      saves++;
      saved = {
        repository: "alex/app",
        connectionId: id,
        updatedAt: "2026-12-31T12:00:00Z",
      };
      return respond(id);
    }
    if (data.operation === "alo-code-github-delete") {
      expect(data.connectionId).toBe(id);
      deletes++;
      saved = null;
      return respond(true);
    }
    expect(data.token).toBeUndefined();
    expect(data.connectionId).toBe(id);
    expect(data.method).toBe("GET");
    requests.push(data.path ?? "");
    if (repositoryUnavailable) return respond({ status: 503, rateLimited: false, body: "{}" });
    const json =
      data.path === "/repos/alex/app"
        ? { default_branch: "main", full_name: "alex/app" }
        : data.path?.includes("/git/trees/")
          ? { tree: [] }
          : { sha: head, tree: { sha: head } };
    return respond({
      status: 200,
      rateLimited: false,
      body: JSON.stringify(json),
    });
  });
  await open(page, "/alo-code");
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  await page.getByLabel("Repository", { exact: true }).fill("alex/app");
  await page.getByLabel("GitHub-Token", { exact: true }).fill(token);
  const remember = page.getByRole("switch", {
    name: /Automatisch wieder verbinden/,
  });
  await expect(remember).not.toBeChecked();
  await remember.check();
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await expect(page.getByRole("heading", { name: "alex/app" })).toBeVisible();
  expect(saves).toBe(1);
  await page.getByRole("link", { name: "Zum Chat" }).click();
  await page.reload();
  // After reloading the chat, the settings dialog is intentionally not open.
  // Wait for the actual saved connection's three GitHub reads, then verify the chat header.
  await expect.poll(() => requests.length).toBe(3);
  await expect(page.locator("main.alo-code-page .alo-mira-sketch-provider")).toContainText(
    "alex/app",
  );
  expect(requests).toEqual([
    "/repos/alex/app",
    "/repos/alex/app/commits/main",
    "/repos/alex/app/git/trees/" + head + "?recursive=1",
  ]);
  expect(saves).toBe(1);
  expect(bodies).toEqual([]);
  expect(writes).toEqual([]);
  const stored = await page.evaluate(
    () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
  );
  expect(stored).not.toContain(token);

  // The account check can fail temporarily after a reload; retry it without
  // entering the token again or making any model/GitHub write request.
  statusUnavailable = true;
  await page.reload();
  const retry = page.getByRole("button", { name: "Gespeicherten Zugang erneut prüfen" });
  await expect(retry).toBeVisible();
  expect(requests).toHaveLength(3);
  statusUnavailable = false;
  await retry.click();
  await expect.poll(() => requests.length).toBe(6);
  await expect(page.locator("main.alo-code-page .alo-mira-sketch-provider")).toContainText(
    "alex/app",
  );
  await expect(retry).toHaveCount(0);

  // A stored credential can be valid while GitHub itself is temporarily unavailable.
  repositoryUnavailable = true;
  await page.reload();
  await expect(retry).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("GitHub meldet Fehler 503");
  expect(requests).toHaveLength(7);
  await toSettings(page);
  await expect(retry).toBeVisible();
  repositoryUnavailable = false;
  await retry.click();
  await expect(page.getByRole("heading", { name: "alex/app" })).toBeVisible();
  expect(requests).toHaveLength(10);
  expect(saves).toBe(1);
  expect(deletes).toBe(0);
  expect(bodies).toEqual([]);
  expect(writes).toEqual([]);

  await page.getByRole("button", { name: "Trennen und Konto-Zugang entfernen" }).click();
  await expect(page.getByLabel("GitHub-Token", { exact: true })).toBeVisible();
  expect(deletes).toBe(1);
  await page.reload();
  await expect(page.getByLabel("GitHub-Token", { exact: true })).toBeVisible();
  expect(requests).toHaveLength(10);
  await expect(retry).toHaveCount(0);
  expect(writes).toEqual([]);
  expect(bodies).toEqual([]);
});

test("classic token is explained before tab-only connection and never sent to account storage", async ({
  member: page,
}) => {
  const { writes, bodies } = await services(page);
  let saves = 0;
  const token = "ghp_classic_fixture";
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: { operation?: string; token?: string };
      });
    if (sent && sent.data?.operation === "alo-code-github-save") {
      saves++;
      return route.fulfill({ json: { result: { reason: "vault-write" }, context: {} } });
    }
    return route.fallback();
  });
  await open(page, "/alo-code");
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  await page.getByLabel("Repository", { exact: true }).fill("alex/app");
  await page.getByLabel("GitHub-Token", { exact: true }).fill(token);
  await page.getByRole("switch", { name: /Automatisch wieder verbinden/ }).check();
  await expect(page.getByText(/Dieses Token kann nur im aktuellen Tab/)).toBeVisible();
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Fine-grained GitHub-Token");
  await expect(page.getByRole("link", { name: "Zum Chat" })).toBeVisible();
  expect(saves).toBe(0);
  expect(writes).toEqual([]);
  expect(bodies).toEqual([]);
  expect(
    await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    ),
  ).not.toContain(token);
});

test("failed account save shows the safe server-side verification reason without claiming storage", async ({
  member: page,
}) => {
  const { writes, bodies } = await services(page);
  let saves = 0;
  const token = "github_pat_AAAAAAAAAAAAAAAAAAAAAAAAA";
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent =
      body &&
      (fromJSON(JSON.parse(body) as SerovalJSON) as {
        data?: { operation?: string; token?: string };
      });
    if (sent && sent.data?.operation === "alo-code-github-save") {
      expect(sent.data.token).toBe(token);
      saves++;
      return route.fulfill({ json: { result: { reason: "github-verification" }, context: {} } });
    }
    return route.fallback();
  });
  await open(page, "/alo-code");
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  await page.getByLabel("Repository", { exact: true }).fill("alex/app");
  await page.getByLabel("GitHub-Token", { exact: true }).fill(token);
  await page.getByRole("switch", { name: /Automatisch wieder verbinden/ }).check();
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("serverseitige Prüfung");
  await expect(page.getByRole("link", { name: "Zum Chat" })).toBeVisible();
  await expect(page.getByText(/^GitHub-Zugang im Konto gespeichert:/)).toHaveCount(0);
  expect(saves).toBe(1);
  expect(writes).toEqual([]);
  expect(bodies).toEqual([]);
  expect(
    await page.evaluate(
      () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
    ),
  ).not.toContain(token);
});
