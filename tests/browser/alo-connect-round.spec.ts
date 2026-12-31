import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";
import type { ConnectRound } from "../../src/lib/alo-connect-round";
test("Alo Connect recipient joins the intended real account round and marks only a voluntary agreed challenge", async ({
  member: page,
}) => {
  const owner = "00000000-0000-4000-8000-000000000001";
  const peer = "00000000-0000-4000-8001-000000000001";
  const id = "00000000-0000-4000-8000-000000000021";
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const messageCount = tables.messages.length;
  const incoming: ConnectRound = {
    id,
    peer,
    host: false,
    title: "Schach Samstag 18 Uhr",
    challenge: "10 Liegestütze",
    loserOnly: true,
    state: "pending",
    expired: false,
    ownResult: null,
    otherReported: false,
    ownDone: false,
  };
  const calls: Record<string, unknown>[] = [];
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  await page.route("**/rest/v1/rpc/alo_connect_round_list", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    expect(route.request().postDataJSON()).toEqual({ p_expected_user: owner });
    return route.fulfill({ json: [incoming], headers: cors });
  });
  await page.route("**/rest/v1/rpc/alo_connect_round_act", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    expect(body.p_expected_user).toBe(owner);
    expect(body.p_id).toBe(id);
    calls.push(body);
    if (body.p_action === "accept") incoming.state = "accepted";
    if (body.p_action === "report") {
      incoming.ownResult = "host";
      incoming.otherReported = true;
      incoming.state = "completed";
    }
    if (body.p_action === "challenge_done") incoming.ownDone = true;
    return route.fulfill({ json: true, headers: cors });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/ai");
  await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
  await page.getByRole("button", { name: "Alo Connect", exact: true }).click();
  const connect = page.getByRole("dialog", { name: "Alo Connect" });
  await connect.getByText(/^Privates Turnier/).click();
  await connect.getByText("Gemeinsame Schachrunde", { exact: true }).click();
  const panel = connect.locator("[data-connect-rounds]");
  await expect(panel.getByText("Schach Samstag 18 Uhr", { exact: true })).toBeVisible();
  await expect(panel.getByText(/Einladung offen/)).toBeVisible();
  await panel.getByRole("button", { name: "Annehmen", exact: true }).click();
  expect(calls).toHaveLength(0);
  await panel.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(panel.getByText(/Runde vereinbart/)).toBeVisible();
  await expect(panel.getByRole("button", { name: "Aufgabe freiwillig erledigt" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Freund gewann", exact: true }).click();
  await panel.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(panel.getByText(/Ergebnis gemeinsam bestätigt/)).toBeVisible();
  await panel.getByRole("button", { name: "Aufgabe freiwillig erledigt" }).click();
  expect(calls).toHaveLength(2);
  await panel.getByRole("button", { name: "Bestätigen", exact: true }).click();
  await expect(
    panel.getByText("Du hast die Aufgabe für dich als erledigt markiert."),
  ).toBeVisible();
  expect(calls.map((c) => [c.p_action, c.p_result])).toEqual([
    ["accept", null],
    ["report", "host"],
    ["challenge_done", null],
  ]);
  expect(tables.messages.length).toBe(messageCount);
});

test("Alo Connect sender previews and saves the planned account round without automatically sending a chat", async ({
  member: page,
}) => {
  const owner = "00000000-0000-4000-8000-000000000001";
  const peer = "00000000-0000-4000-8001-000000000001";
  const tables = await fillAccount(page);
  tables.postfach_items = [];
  const messageCount = tables.messages.length;
  const calls: Record<string, unknown>[] = [];
  const rounds: ConnectRound[] = [];
  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "*",
  };
  await page.route("**/rest/v1/rpc/alo_connect_round_list", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    return route.fulfill({ json: rounds, headers: cors });
  });
  await page.route("**/rest/v1/rpc/alo_connect_round_create", async (route) => {
    if (route.request().method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: cors });
    const body = route.request().postDataJSON() as Record<string, unknown>;
    expect(body.p_expected_user).toBe(owner);
    expect(body.p_guest).toBe(peer);
    calls.push(body);
    rounds.push({
      id: String(body.p_id),
      peer,
      host: true,
      title: String(body.p_title),
      challenge: String(body.p_challenge),
      loserOnly: Boolean(body.p_loser_only),
      state: "pending",
      expired: false,
      ownResult: null,
      otherReported: false,
      ownDone: false,
    });
    return route.fulfill({ json: true, headers: cors });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/ai");
  await page.getByLabel("Anhänge und Werkzeuge öffnen").click();
  await page.getByRole("button", { name: "Alo Connect", exact: true }).click();
  const connect = page.getByRole("dialog", { name: "Alo Connect" });
  await connect.getByText(/^Privates Turnier/).click();
  await connect.getByText("Neues Turnier · Alo Connect").click();
  await connect
    .getByLabel("Alo Connect · Welche Runde planst du?")
    .fill("Schach morgen um 18:30 Uhr. Der Verlierer macht zehn Liegestütze.");
  await connect.getByRole("button", { name: "Plan lokal entwerfen" }).click();
  await connect.getByText("Gemeinsame Schachrunde", { exact: true }).click();
  const panel = connect.locator("[data-connect-rounds]");
  await panel.getByRole("button", { name: "Aktuellen Alo-Connect-Plan übernehmen" }).click();
  await panel.getByLabel("Bestätigten Freund auswählen").selectOption(peer);
  await panel.getByRole("button", { name: "Rundeneinladung prüfen" }).click();
  expect(calls).toHaveLength(0);
  await expect(panel.getByText(/zur Schachrunde.*einladen/)).toBeVisible();
  await panel.getByRole("button", { name: "Rundeneinladung bestätigen" }).click();
  await expect(panel.getByText(/Einladung im Alo-Konto gespeichert/)).toBeVisible();
  expect(calls).toHaveLength(1);
  expect(calls[0].p_title).toMatch(/18:30 Uhr/);
  expect(calls[0].p_challenge).toMatch(/Freiwillig/);
  expect(calls[0].p_loser_only).toBe(true);
  await expect(
    panel.getByRole("button", { name: "Rundeneinladung als Nexus-Entwurf" }),
  ).toBeVisible();
  expect(tables.messages.length).toBe(messageCount);
});
