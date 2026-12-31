import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

test("Alo Connect creates only an editable Nexus invitation draft, not a sent message", async ({
  member: page,
}) => {
  const tables = await fillAccount(page);
  tables.postfach_items = tables.postfach_items.filter((item) => item.kind !== "battle_invitation");
  await page.route("**/rest/v1/rpc/get_my_pending_battle_invitations", async (route) => {
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
      "access-control-allow-methods": "*",
    };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    await route.fulfill({ json: [], headers });
  });
  const original = tables.messages.length;
  await open(page, "/ai");
  await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
  await page.getByRole("button", { name: "Alo Connect", exact: true }).click();
  const connect = page.getByRole("dialog", { name: "Alo Connect" });
  await connect.getByText(/^Privates Turnier/).click();
  await connect.getByText("Neues Turnier · Alo Connect").click();
  await connect
    .getByLabel("Alo Connect · Welche Runde planst du?")
    .fill("Schach morgen um 18:30 Uhr, freiwillig zehn Liegestütze.");
  await connect.getByRole("button", { name: "Plan lokal entwerfen" }).click();
  for (const [index, name] of ["Alex", "Mia", "Ben", "Emre"].entries()) {
    await connect.getByLabel("Person " + (index + 1), { exact: true }).fill(name);
  }
  await connect.getByRole("button", { name: "Einladung als Nexus-Entwurf" }).click();
  const dialog = page.getByRole("dialog", { name: "Einladung als Nexus-Entwurf" });
  await expect(dialog.getByRole("button", { name: /^In Nexus teilen/ })).toHaveCount(0);
  await dialog.getByLabel("Nexus-Empfänger").selectOption({ label: "Frühsport Blankenese" });
  const draft = dialog.getByLabel("Nexus-Einladungsentwurf bearbeiten");
  await expect(draft).toHaveValue(/18:30 Uhr/);
  await expect(draft).toHaveValue(/Alex gegen Mia/);
  await expect(draft).toHaveValue(/Freiwillig/);
  await dialog.getByRole("button", { name: "Entwurf im Nexus-Composer öffnen" }).click();
  await expect(page).toHaveURL(/\/chat/);
  await expect(page.getByRole("textbox", { name: "Nachricht in Nexus Chat" })).toHaveValue(
    /Alex gegen Mia/,
  );
  expect(tables.messages.length).toBe(original);
});
