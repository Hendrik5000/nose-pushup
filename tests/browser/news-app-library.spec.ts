import { expect, test } from "./fixtures";
import { fillAccount } from "./filled-account";
import { open, problems } from "./checks";

for (const width of [320, 390])
  test(`News is a normal Alo app, search favorite and local Dock pin (${width}px)`, async ({
    member: page,
  }) => {
    (await fillAccount(page)).postfach_items = [];
    let newsCloudWrites = 0;
    page.on("request", (request) => {
      if (!request.url().includes("alo_save_account_preference")) return;
      try {
        const body = request.postDataJSON();
        if (body?.p_key === "dock-layout" && JSON.stringify(body.p_value).includes('"news"'))
          newsCloudWrites++;
      } catch {
        /* not a preference request */
      }
    });
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/areas");
    const library = page.getByRole("navigation", { name: "Alle Alo-Apps" });
    const apps = page.getByRole("searchbox", { name: "Apps suchen" });
    const tile = library.getByRole("region", { name: "KI & Kommunikation" });
    await expect(tile.getByRole("link", { name: "Alo News", exact: true })).toBeVisible();
    await apps.fill("Neuigkeiten");
    await expect(library.getByRole("link", { name: "Alo News", exact: true })).toHaveCount(1);
    await expect(library.getByRole("link", { name: "Alo News", exact: true })).toHaveAttribute(
      "href",
      "/news",
    );
    const canonical = () =>
      page.evaluate(() =>
        localStorage.getItem("alo-shell-dock-v2:00000000-0000-4000-8000-000000000001"),
      );
    await page.getByRole("button", { name: "Dock bearbeiten" }).click();
    const before = await canonical();
    await tile.getByRole("button", { name: "Dock-Platz für Alo News auswählen" }).press("Enter");
    await page.getByRole("button", { name: "Neonhain ersetzen" }).click();
    const editor = page.getByRole("region", { name: "Dock-Kontoabgleich" });
    await expect(editor).toContainText("Dein bisheriges Konto-Dock bleibt erhalten");
    expect(await canonical()).toBe(before);
    await page.getByRole("button", { name: "Fertig" }).click();
    const dock = page.getByRole("navigation", { name: "Alo-Dock" });
    await dock.getByRole("link", { name: "Alo News", exact: true }).click();
    await expect(page).toHaveURL(/\/news$/);
    await expect(dock.getByRole("link", { name: "Alo News", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.reload();
    await expect(dock.getByRole("link", { name: "Alo News", exact: true })).toBeVisible();
    expect(await canonical()).toBe(before);
    await open(page, "/health");
    await page.keyboard.press("Control+k");
    const search = page.getByRole("searchbox", { name: "Überall suchen" });
    await search.fill("Alo News");
    const hit = page
      .getByRole("dialog")
      .locator("article")
      .filter({ has: page.getByRole("heading", { name: "Alo News", exact: true }) });
    await hit.getByRole("button", { name: "Alo News als Suchfavorit anheften" }).click();
    await search.fill("");
    await expect(
      hit.getByRole("button", { name: "Alo News von Suchfavoriten lösen" }),
    ).toBeVisible();
    await expect(hit.getByRole("link", { name: "Quelle öffnen" })).toHaveAttribute("href", "/news");
    // Spotlight deliberately uses the complete row as its touch target at 320px.
    await hit.click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL(/\/news$/);
    await expect(search).toHaveCount(0);
    await page.goto("/areas");
    await page.getByRole("button", { name: "Dock bearbeiten" }).click();
    await page.getByRole("button", { name: "Bisheriges Konto-Dock wieder nutzen" }).click();
    await page.getByRole("button", { name: "Nicht verwerfen" }).click();
    await expect(dock.getByRole("link", { name: "Alo News", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Bisheriges Konto-Dock wieder nutzen" }).click();
    await page
      .getByRole("button", { name: "Lokale Anordnung verwerfen und Konto-Dock nutzen" })
      .click();
    await expect(dock.getByRole("link", { name: "Neonhain", exact: true })).toBeVisible();
    await expect(dock.getByRole("link", { name: "Alo News", exact: true })).toHaveCount(0);
    const feedback = page
      .getByRole("status")
      .filter({ hasText: "Bisheriges Konto-Dock wieder aktiv." });
    await expect(feedback).toBeVisible();
    const statusBox = await feedback.boundingBox();
    const backBox = await page.getByRole("link", { name: "Zurück zu Mira" }).boundingBox();
    expect(statusBox).not.toBeNull();
    expect(backBox).not.toBeNull();
    expect(statusBox!.y).toBeGreaterThanOrEqual(backBox!.y + backBox!.height);
    expect(await canonical()).toBe(before);
    expect(newsCloudWrites).toBe(0);
    expect(await problems(page)).toEqual([]);
    expect(
      await page
        .locator(".alo-shell-library-scroll")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
  });
