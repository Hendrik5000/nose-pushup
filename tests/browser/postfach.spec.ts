import type { Page } from "@playwright/test";
import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

async function inbox(page: Page) {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter(({ kind }) => kind !== "battle_invitation");
  await open(page, "/postfach");
  return tables;
}
const past = (page: Page) => page.getByRole("region", { name: "Verlauf" });

test("a message offers its rare actions in one menu that the keyboard can use", async ({
  member: page,
}) => {
  await inbox(page);
  const more = page.getByRole("button", { name: "Mehr zu „Verpasster Anruf“" });
  await more.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Meldung kopieren" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Meldung löschen" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(past(page).getByText("Verpasster Anruf")).toHaveCount(0);
  await expect(past(page).getByRole("heading", { name: "Battle angenommen" })).toBeVisible();
});

test("the history is emptied only after a second tap", async ({ member: page }) => {
  await inbox(page);
  await page.getByRole("button", { name: "Verlauf leeren" }).click();
  const ask = page.getByRole("region", { name: "Verlauf leeren bestätigen" });
  await expect(ask.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await expect(past(page).getByText("Verpasster Anruf")).toBeVisible();
  await ask.getByRole("button", { name: "Entfernen" }).click();
  await expect(past(page).getByText("Verpasster Anruf")).toHaveCount(0);
});

test("a request stands in one piece at 320 px, also in a wide font", async ({ member: page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await inbox(page);
  await page.addStyleTag({ content: '* { font-family: "DejaVu Sans" !important; }' });
  const title = page.getByRole("heading", { name: "Freundschaftsanfrage" });
  await expect(title).toBeVisible();
  const lines = await title.evaluate(
    (node) => node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight),
  );
  expect(Math.round(lines)).toBe(1);
  await expect(page.getByTestId("my-friend-code")).toHaveText("ANNA-42KM");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBe(0);
});

test("the global Nexus call lock preserves history and writing but never starts calls or media", async ({
  member: page,
}) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (
      /\/(?:start_call|respond_to_call|end_call|send_call_signal|get_my_incoming_calls|calls|call_signals)$/.test(
        pathname,
      )
    )
      calls.push(pathname);
  });
  await page.addInitScript(() => {
    // Pretend the browser can open a call, and fail if either media API actually runs.
    const state = { media: 0, peer: 0 };
    Object.assign(window, { __nexusCallProbe: state });
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async () => {
        state.media++;
        throw new Error("Nexus call capture should never run");
      };
    Object.defineProperty(window, "RTCPeerConnection", {
      configurable: true,
      value: class {
        constructor() {
          state.peer++;
          throw new Error("Nexus peer should never run");
        }
      },
    });
  });
  await inbox(page);
  await expect(past(page).getByText("Verpasster Anruf")).toBeVisible();
  await expect(past(page).getByRole("button", { name: "Schreiben" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Zurückrufen" })).toHaveCount(0);
  const mediaProbe = () =>
    page.evaluate(
      () =>
        (window as Window & { __nexusCallProbe?: { media: number; peer: number } })
          .__nexusCallProbe,
    );
  expect(await mediaProbe()).toEqual({ media: 0, peer: 0 });
  await open(page, "/chat");
  await expect(page.getByRole("complementary", { name: "Chats und Räume" })).toBeVisible();
  await expect(page.locator("[data-social-call], [data-alo-call-restore]")).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: /eingehender.*anruf/i })).toHaveCount(0);
  expect(await mediaProbe()).toEqual({ media: 0, peer: 0 });
  await open(page, "/settings/notifications");
  await expect(page.getByText("Nexus-Anrufe", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Netzwerk prüfen" })).toHaveCount(0);
  expect(await mediaProbe()).toEqual({ media: 0, peer: 0 });
  expect(calls).toEqual([]);
});
