import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("Mira retries an explicitly removed memory but never restores it from the account", async ({
  member: page,
}) => {
  const account = await fillAccount(page);
  account.postfach_items = [];
  const owner = "00000000-0000-4000-8000-000000000001";
  const note = {
    id: "local-note",
    text: "Meine Testnotiz",
    createdAt: "2026-12-30T12:00:00Z",
    source: "manual",
  };
  const rows = new Map([
    [note.id, { id: note.id, text: note.text, created_at: note.createdAt, source: note.source }],
  ]);
  const deleted = new Set<string>();
  let refuseDelete = true;
  let deleteAttempts = 0;
  let recreateAttempts = 0;
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  await page.addInitScript(
    ({ owner, note }) => {
      localStorage.setItem("alo-mira-memory-enabled-v1:" + owner, "1");
      localStorage.setItem("alo-mira-memory-notes-v1:" + owner, JSON.stringify([note]));
    },
    { owner, note },
  );
  await page.route("**/rest/v1/mira_memory_notes?*", (route) =>
    route.fulfill({ json: [...rows.values()], headers: cors }),
  );
  await page.route("**/rest/v1/rpc/mira_memory_deleted_ids_for_owner", (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as { p_expected_user: string; p_ids: string[] };
    expect(body.p_expected_user).toBe(owner);
    return route.fulfill({
      json: body.p_ids.filter((id) => deleted.has(id)),
      headers: cors,
    });
  });
  await page.route("**/rest/v1/rpc/mira_memory_save_for_owner", (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as {
      p_expected_user: string;
      p_id: string;
      p_text: string;
      p_source: string;
      p_created_at: string;
    };
    expect(body.p_expected_user).toBe(owner);
    if (deleted.has(body.p_id)) recreateAttempts += 1;
    else
      rows.set(body.p_id, {
        id: body.p_id,
        text: body.p_text,
        created_at: body.p_created_at,
        source: body.p_source,
      });
    return route.fulfill({ json: !deleted.has(body.p_id), headers: cors });
  });
  await page.route("**/rest/v1/rpc/mira_memory_delete_for_owner", (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as {
      p_expected_user: string;
      p_ids: string[];
      p_clear_id: string | null;
    };
    expect(body.p_expected_user).toBe(owner);
    deleteAttempts += 1;
    if (refuseDelete)
      return route.fulfill({
        status: 503,
        json: { message: "Temporarily offline" },
        headers: cors,
      });
    for (const id of body.p_ids) {
      rows.delete(id);
      deleted.add(id);
    }
    return route.fulfill({ json: true, headers: cors });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/settings/apps/mira");
  const fold = page
    .locator(".settings-fold")
    .filter({ has: page.getByText("Mira-Gedächtnis", { exact: true }) });
  await fold.locator("summary").click();
  await expect(fold.getByText("Kontext-Gedächtnis")).toBeVisible();
  const remove = page.getByRole("button", { name: "Notiz löschen: Meine Testnotiz" });
  await expect(remove).toBeVisible();
  await remove.click();
  await expect(
    page.getByText("Cloud-Löschung wird beim nächsten Abgleich erneut versucht.", { exact: false }),
  ).toBeVisible();
  expect(rows.has(note.id)).toBe(true);
  expect(deleteAttempts).toBeGreaterThan(0);
  await expect(remove).toHaveCount(0);

  refuseDelete = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => rows.has(note.id)).toBe(false);
  await expect(remove).toHaveCount(0);
  expect(recreateAttempts).toBe(0);
  await page.getByRole("button", { name: "Gedächtnis leeren", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ja, Gedächtnis leeren" })).toBeVisible();
  await fold.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await expect(page.getByRole("button", { name: "Ja, Gedächtnis leeren" })).toHaveCount(0);
  await fold.getByLabel("Neue Gedächtnisnotiz").fill("Meine neue Erinnerung");
  await fold.getByRole("button", { name: "Merken", exact: true }).click();
  await expect(fold.getByText("Im Konto gespeichert.", { exact: true })).toBeVisible();
  expect([...rows.values()].map((row) => row.text)).toContain("Meine neue Erinnerung");
});
