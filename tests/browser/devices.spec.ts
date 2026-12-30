import { open, problems } from "./checks";
import { fillDevices, PC, PHONE } from "./filled-devices";
import { expect, test } from "./fixtures";

test("a computer is used by tapping, and closing something asks first", async ({
  member: page,
}) => {
  const { asked } = await fillDevices(page, [PC, PHONE], ({ toolId }) => ({
    status: "ok",
    detail:
      toolId === "fenster.liste"
        ? '[{"handle":"1A2B","processId":12,"title":"Rechnung"},{"handle":"3C","proc'
        : "Erledigt.",
  }));
  const actions = () => asked.filter(({ action }) => action === "dispatch");
  await open(page, "/mira-devices");
  await page.getByRole("button", { name: "Edge" }).click();
  await expect(page.getByText("Erledigt.")).toBeVisible();
  expect(actions().at(-1)).toMatchObject({ toolId: "programme.starten", args: { app: "msedge" } });

  await page.getByRole("button", { name: "Fenster zeigen" }).click();
  const list = page.getByRole("list", { name: "Offene Fenster" });
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(page.getByText("Das Gerät hat nur den Anfang der Liste geschickt.")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  await page.getByRole("button", { name: "Mehr zu Rechnung" }).click();
  await page.getByRole("menuitem", { name: "Schließen …" }).click();
  const before = actions().length;
  await expect(page.getByText(/„Rechnung“ schließen\?/)).toBeVisible();
  expect(actions()).toHaveLength(before);
  await page.getByRole("button", { name: "Ja, schließen" }).click();
  await expect(list.getByText("Rechnung")).toHaveCount(0);
  expect(actions().at(-1)).toMatchObject({
    toolId: "programme.beenden",
    args: { processId: 12 },
    confirmation: true,
  });

  // What is not allowed offers no buttons, but says what is missing.
  await page.getByText("Tastatur und Maus").click();
  await expect(page.getByText(/Eingaben auf „Steuern“/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Klicken" })).toHaveCount(0);
});

test("a file is only changed after a second yes", async ({ member: page }) => {
  const { asked } = await fillDevices(page, [PC], ({ toolId }) => ({
    status: "ok",
    detail:
      toolId === "dateien.auflisten"
        ? '[{"name":"Fotos","type":"folder"},{"name":"Liste.txt","type":"file"}]'
        : "Milch",
  }));
  await open(page, "/mira-devices");
  await page.getByText("Desktop, Dokumente und Downloads").first().click();
  await page.getByRole("button", { name: "Dokumente", exact: true }).click();
  await page.getByRole("button", { name: "Fotos", exact: true }).click();
  await expect(page.getByText("Dokumente / Fotos")).toBeVisible();
  expect(asked.at(-1)).toMatchObject({ args: { root: "Documents", path: "Fotos" } });
  await page.getByRole("button", { name: "Liste.txt", exact: true }).click();
  await expect(page.getByText("Milch")).toBeVisible();
  expect(asked.at(-1)).toMatchObject({ args: { root: "Documents", path: "Fotos/Liste.txt" } });

  await page.getByRole("button", { name: "Mehr zu Liste.txt" }).click();
  await page.getByRole("menuitem", { name: "Umbenennen …" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Einkauf.txt");
  const before = asked.length;
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  expect(asked).toHaveLength(before);
  expect(await problems(page)).toEqual([]);
  await page.getByRole("button", { name: "Ja, ändern" }).click();
  await expect
    .poll(() => asked.find(({ toolId }) => toolId === "dateien.umbenennen"))
    .toMatchObject({
      args: { root: "Documents", path: "Fotos/Liste.txt", newName: "Einkauf.txt" },
      confirmation: true,
    });
});

test("a slow file listing cannot be relabeled as another folder", async ({ member: page }) => {
  let release!: () => void;
  const slow = new Promise<void>((resolve) => (release = resolve));
  const { asked } = await fillDevices(page, [PC], async ({ toolId, args }) => {
    if (toolId !== "dateien.auflisten") return { status: "ok", detail: "Dateiinhalt" };
    const root = (args as { root: string }).root;
    if (root === "Documents") {
      await slow;
      return { status: "ok", detail: '[{"name":"Dokument.txt","type":"file"}]' };
    }
    return { status: "error", detail: '[{"name":"FalscheListe.txt","type":"file"}]' };
  });
  await open(page, "/mira-devices");
  await page.getByText("Desktop, Dokumente und Downloads").first().click();
  const documents = page.getByRole("button", { name: "Dokumente", exact: true });
  const downloads = page.getByRole("button", { name: "Downloads", exact: true });
  await documents.click();
  try {
    await expect(downloads).toBeDisabled();
    await expect
      .poll(() => asked.filter(({ toolId }) => toolId === "dateien.auflisten").length)
      .toBe(1);
  } finally {
    release();
  }
  await expect(page.getByRole("button", { name: "Dokument.txt", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Dokument.txt", exact: true }).click();
  await expect(page.getByText("Dateiinhalt")).toBeVisible();
  expect(asked.at(-1)).toMatchObject({ args: { root: "Documents", path: "Dokument.txt" } });
  await downloads.click();
  await expect(page.locator('.device-answer[data-ok="false"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "FalscheListe.txt", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Dokument.txt", exact: true })).toHaveCount(0);
});

test("a phone gets a slider, and only what it can do is listed", async ({ member: page }) => {
  const { asked } = await fillDevices(page, [PHONE], () => ({ status: "ok", detail: "Gesetzt." }));
  await open(page, "/mira-devices");
  await expect(page.getByText("Programme und Fenster")).toHaveCount(0);
  await expect(page.getByRole("group", { name: /^Freigabe für/ })).toHaveCount(2);
  const slider = page.getByRole("slider", { name: /Lautstärke/ });
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("Gesetzt.")).toBeVisible();
  // Only where it came to rest.
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ toolId: "audio.lautstaerke", args: { volumePercent: 60 } });
  await page
    .getByRole("group", { name: "Freigabe für Audio" })
    .getByRole("button", { name: "Aus" })
    .click();
  await expect(page.getByText("Noch nicht freigegeben")).toBeVisible();
  expect(asked.at(-1)).toMatchObject({
    action: "permissions",
    permissions: { ...PHONE.permissions, audio: "keine" },
  });
});

test("a failed action never looks like a success", async ({ member: page }) => {
  await fillDevices(page, [PC], () => ({ status: "timeout" }));
  await open(page, "/mira-devices");
  await page.getByRole("button", { name: "Lauter" }).click();
  await expect(page.getByText(/Das Gerät hat nicht geantwortet/)).toBeVisible();
  await expect(page.locator('.device-answer[data-ok="false"]')).toHaveCount(1);
});

test("the stop asks once, stops everything and can be reset", async ({ member: page }) => {
  const { asked } = await fillDevices(page, [PC]);
  await open(page, "/mira-devices");
  await page.getByRole("button", { name: "Alles stoppen" }).click();
  await expect(page.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Ja, alle Geräte stoppen" }).click();
  await expect(page.getByRole("heading", { name: "Not-Aus ist aktiv" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Lauter" })).toHaveCount(0);
  expect(await problems(page)).toEqual([]);
  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(page.getByRole("button", { name: "Lauter" })).toBeVisible();
});

test("the screen is only shown on request and ends again", async ({ member: page }) => {
  const { asked } = await fillDevices(page, [PC]);
  await open(page, "/mira-devices");
  await expect(page.getByRole("img", { name: "Bildschirm von Arbeitszimmer" })).toHaveCount(0);
  expect(asked).toEqual([]);
  await page.getByRole("button", { name: "Bildschirm ansehen" }).click();
  await expect(page.getByRole("img", { name: "Bildschirm von Arbeitszimmer" })).toBeVisible();
  await page.getByRole("button", { name: "Beenden", exact: true }).click();
  await expect(page.getByRole("img", { name: "Bildschirm von Arbeitszimmer" })).toHaveCount(0);
  expect(asked.at(-1)).toMatchObject({ action: "screen", active: false });
});

test("a new device appears by itself once its code was typed in", async ({ member: page }) => {
  const { state } = await fillDevices(page, []);
  await open(page, "/mira-devices");
  await expect(page.getByRole("heading", { name: "Verbinde dein erstes Gerät" })).toBeVisible();
  await page.getByRole("button", { name: "Code holen" }).click();
  await expect(page.getByLabel("Code 4 8 2 9 1 5")).toBeVisible();
  expect(await problems(page)).toEqual([]);
  state.devices = [structuredClone(PHONE)];
  await expect(page.getByText(/Mein Handy ist gekoppelt/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByLabel("Code 4 8 2 9 1 5")).toHaveCount(0);
  await page.getByText("Über dieses Gerät").click();
  await page.getByRole("button", { name: "Gerät entkoppeln …" }).click();
  await page.getByRole("button", { name: "Ja, entkoppeln" }).click();
  await expect(page.getByRole("heading", { name: "Verbinde dein erstes Gerät" })).toBeVisible();
});
