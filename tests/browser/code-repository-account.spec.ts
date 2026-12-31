import { open } from "./checks";
import { expect, test } from "./fixtures";
import { connectMira } from "./filled-mira";

test("Alo Code prefills the scoped account repository and keeps GitHub credentials out of storage", async ({
  member: page,
}) => {
  const owner = "00000000-0000-4000-8000-000000000001";
  const other = "00000000-0000-4000-8000-000000000002";
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  await page.addInitScript(
    ([a, b]) => {
      if (!localStorage.getItem("alo-code-setup:" + a))
        localStorage.setItem("alo-code-setup:" + a, JSON.stringify({ repository: "old/project" }));
      localStorage.setItem("alo-code-setup:" + b, JSON.stringify({ repository: "other/private" }));
    },
    [owner, other],
  );
  const writes: string[] = [];
  await page.route("https://api.github.com/**", (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (req.method() !== "GET") writes.push(req.method());
    const path = new URL(req.url()).pathname.replace("/repos/team/demo", "");
    const json =
      path === ""
        ? { default_branch: "main", full_name: "Team/Demo" }
        : path === "/git/trees/base"
          ? { tree: [] }
          : { sha: "base", tree: { sha: "base" } };
    return route.fulfill({ headers: cors, json });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/alo-code");
  await connectMira(page);
  await page.getByRole("link", { name: "Repository verbinden" }).click();
  const field = page.getByLabel("Repository", { exact: true });
  await expect(field).toHaveValue("old/project");
  await page.evaluate(async (id) => {
    const path = "/src/lib/account-preferences-sync.ts";
    const { saveAccountPreference } = (await import(
      path
    )) as typeof import("../../src/lib/account-preferences-sync");
    saveAccountPreference(id, "alo-code-repository", "cloud/project");
  }, owner);
  await expect(field).toHaveValue("cloud/project");
  await field.fill("team/demo");
  await page.evaluate(async (id) => {
    const path = "/src/lib/account-preferences-sync.ts";
    const { saveAccountPreference } = (await import(
      path
    )) as typeof import("../../src/lib/account-preferences-sync");
    saveAccountPreference(id, "alo-code-repository", "cloud/changed");
  }, owner);
  await expect(field).toHaveValue("team/demo");
  await page.getByLabel("GitHub-Token").fill("synthetic-gh-token");
  await page.getByRole("button", { name: "Verbinden", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Team/Demo", exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      (a) =>
        Object.entries(localStorage)
          .filter(([k]) => k.startsWith("alo-code-repository:v2:") && k.endsWith(a))
          .map(([, v]) => v),
      owner,
    ),
  ).toContain("Team/Demo");
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain(
    "synthetic-gh-token",
  );
  expect(writes).toEqual([]);
  await page.reload();
  await expect(page.getByLabel("Repository", { exact: true })).toHaveValue("Team/Demo");
  await expect(page.getByLabel("GitHub-Token")).toHaveValue("");
});
