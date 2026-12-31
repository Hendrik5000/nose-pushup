import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("Nexus DM Secret Drop requires confirmation and only shows server-released text", async ({
  member: page,
}) => {
  const account = "00000000-0000-4000-8000-000000000001";
  const peer = "00000000-0000-4000-8001-000000000001";
  const conversation = "00000000-0000-4000-8021-000000000001";
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const original = tables.messages.length;
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  let released = false;
  let sends = 0;
  let created: null | {
    id: string;
    senderId: string;
    opensAt: string;
    createdAt: string;
    released: boolean;
    body: null;
  } = null;
  await page.route("**/rest/v1/rpc/alo_nexus_secret_drop_list", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as {
      p_expected_user: string;
      p_conversation: string;
    };
    expect(body.p_expected_user).toBe(account);
    expect(body.p_conversation).toBe(conversation);
    return route.fulfill({
      json: [
        {
          id: "00000000-0000-4000-8000-000000000021",
          senderId: peer,
          opensAt: new Date(Date.now() + 3600_000).toISOString(),
          createdAt: new Date().toISOString(),
          released,
          body: released ? "Die freigegebene Testnachricht" : null,
        },
        ...(created ? [created] : []),
      ],
      headers: cors,
    });
  });
  await page.route("**/rest/v1/rpc/alo_nexus_secret_drop_create", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as {
      p_expected_user: string;
      p_conversation: string;
      p_id: string;
      p_opens_at: string;
      p_body: string;
    };
    expect(body.p_expected_user).toBe(account);
    expect(body.p_conversation).toBe(conversation);
    expect(body.p_body).toBe("Mein synthetischer Secret Drop");
    sends += 1;
    created = {
      id: body.p_id,
      senderId: account,
      opensAt: body.p_opens_at,
      createdAt: new Date().toISOString(),
      released: false,
      body: null,
    };
    return route.fulfill({ json: true, headers: cors });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/chat");
  await page
    .getByRole("complementary", { name: "Chats und Räume" })
    .getByRole("button", { name: /Mia Sommerfeld/ })
    .click();
  await expect(page.locator(".nx-row").first()).toBeVisible();
  await page.getByRole("button", { name: /Chat-Info öffnen/ }).click();
  const info = page.getByRole("dialog", { name: /Mia/ });
  await info.getByText("Secret Drop", { exact: true }).click();
  await expect(info.getByText("Für dich", { exact: true })).toBeVisible();
  await expect(info.getByText("Die freigegebene Testnachricht")).toHaveCount(0);
  await info.getByLabel("Nachricht", { exact: true }).fill("Mein synthetischer Secret Drop");
  const date = await page.evaluate(() => {
    const at = new Date(Date.now() + 3600_000);
    return new Date(at.getTime() - at.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  await info.getByLabel("Öffnen ab", { exact: true }).fill(date);
  await info.getByRole("button", { name: "Secret Drop prüfen" }).click();
  expect(sends).toBe(0);
  await info.getByRole("button", { name: "Secret Drop verbindlich senden" }).click();
  await expect(info.getByText("Secret Drop im Zweierchat gespeichert.")).toBeVisible();
  expect(sends).toBe(1);
  expect(tables.messages.length).toBe(original);
  released = true;
  await info.getByRole("button", { name: "Secret Drops aktualisieren" }).click();
  await expect(info.getByText("Die freigegebene Testnachricht")).toBeVisible();
  await info.getByRole("button", { name: "Hinweis als Nachricht vorbereiten" }).click();
  const composer = page.getByRole("textbox", { name: "Nachricht in Nexus Chat" });
  await expect(composer).toHaveValue(/^🔒 Secret Drop/);
  await expect(composer).not.toHaveValue(/synthetischer Secret Drop/);
  expect(tables.messages.length).toBe(original);
});
