import { open, problems } from "./checks";
import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";

test("Alo News is discoverable, filters actual news, links to season and never reads private activity into the feed", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  const ownId = "00000000-0000-4000-8000-000000000001";
  tables.postfach_items = [
    {
      id: "00000000-0000-4000-8000-000000000021",
      user_id: ownId,
      kind: "feature_release",
      from_user_id: null,
      ref_id: "00000000-0000-4000-8000-000000000022",
      payload: {
        title: "Alo Test-Mitteilung",
        body: "Eine offizielle Meldung aus dem Test-Postfach.",
      },
      read_at: null,
      created_at: "2026-12-31T23:25:00Z",
    },
    {
      id: "00000000-0000-4000-8000-000000000023",
      user_id: ownId,
      kind: "missed_call",
      from_user_id: "00000000-0000-4000-8000-000000000024",
      payload: { from_name: "Private Test-Person", call_kind: "audio" },
      read_at: null,
      created_at: "2026-12-31T23:26:00Z",
    },
  ];
  let postfachWrites = 0;
  page.on("request", (request) => {
    if (
      request.url().includes("/rest/v1/postfach_items") &&
      !["GET", "OPTIONS", "HEAD"].includes(request.method())
    ) {
      postfachWrites++;
    }
  });
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/areas");
  await page.getByRole("searchbox", { name: "Apps suchen" }).fill("Alo News");
  await page.getByRole("link", { name: /^Alo News/ }).click();
  await expect(page).toHaveURL(/\/news$/);
  await expect(page.getByRole("heading", { name: "Alo News" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toBeVisible();
  await expect(page.getByText("Private Test-Person")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Saison & Alo-Events/ })).toHaveAttribute(
    "href",
    "/season",
  );
  await page.getByRole("button", { name: "Mitteilungen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silvester in Alo" })).toHaveCount(0);

  await page.getByRole("button", { name: "Events", exact: true }).click();
  const event = page
    .locator("article")
    .filter({ has: page.getByRole("heading", { name: "Silvester in Alo" }) });
  await expect(event).toBeVisible();
  await event.locator("summary").click();
  await expect(event.getByRole("link", { name: /^Quelle: GitHub #1041/ })).toHaveAttribute(
    "href",
    "https://github.com/Hendrik5000/nose-pushup/pull/1041",
  );
  await expect(page.getByRole("heading", { name: "Alo Test-Mitteilung" })).toHaveCount(0);
  await page.getByRole("button", { name: "Alle", exact: true }).click();
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("Favoriten");
  await expect(page.getByRole("heading", { name: "Deine Werkzeug-Favoriten" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Silvester in Alo" })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("keine-treffer");
  await expect(page.getByText("Keine passenden Beiträge.", { exact: false })).toBeVisible();
  await page.getByRole("searchbox", { name: "News durchsuchen" }).fill("");
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 760 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    expect(await problems(page)).toEqual([]);
  }
  expect(postfachWrites).toBe(0);
  expect(tables.postfach_items[0].read_at).toBeNull();
});
