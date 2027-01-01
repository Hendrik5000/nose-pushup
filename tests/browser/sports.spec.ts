import type { Page, Route } from "@playwright/test";
import { fromJSON, type SerovalJSON } from "seroval";
import { expect, test } from "./fixtures";
import { open } from "./checks";

/** Feste Uhrzeit: Montag, 28. Dezember 2026, 16:00 Uhr in Deutschland. */
const NOW = new Date("2026-12-28T15:00:00Z");
const headers = { "access-control-allow-origin": "*" };
const teams = ["FC Bayern München", "Borussia Dortmund", "SC Freiburg", "1. FC Köln"];
const crest =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h9v9z"/></svg>';

type Icons = Record<string, string | undefined>;
const team = (name: string, icons: Icons) => ({
  teamId: teams.indexOf(name) + 1,
  teamName: name,
  shortName: name.replace(/^(1\. )?(FC|SC|Borussia) /, ""),
  teamIconUrl: icons[name],
});
const match = (
  id: number,
  round: number,
  kickOff: string,
  [home, away]: [string, string],
  goals: [number, number] | null,
  icons: Icons,
) => ({
  matchID: id,
  matchIsFinished: goals !== null,
  matchDateTimeUTC: kickOff,
  team1: team(home, icons),
  team2: team(away, icons),
  group: { groupName: `${round}. Spieltag`, groupOrderID: round },
  matchResults: goals ? [{ resultTypeID: 2, pointsTeam1: goals[0], pointsTeam2: goals[1] }] : [],
  goals: goals
    ? [
        {
          goalGetterName: "Musterfrau",
          matchMinute: 12,
          scoringTeamId: teams.indexOf(home) + 1,
          scoreTeam1: 1,
          scoreTeam2: 0,
        },
      ]
    : [],
});

async function sportsSources(
  page: Page,
  {
    icons = {},
    reachable = () => true,
    sportsDbMatch = false,
    sportsDbAvailable = true,
  }: {
    icons?: Icons;
    reachable?: () => boolean;
    sportsDbMatch?: boolean;
    sportsDbAvailable?: boolean;
  } = {},
) {
  const requests: string[] = [];
  await page.clock.setFixedTime(NOW);
  const answer = (handler: (url: URL) => unknown) => (route: Route) => {
    const url = new URL(route.request().url());
    requests.push(url.pathname + url.search);
    return reachable() ? route.fulfill({ json: handler(url), headers }) : route.abort();
  };
  const plan = [
    match(1, 15, "2026-12-27T14:30:00Z", [teams[0], teams[1]], [2, 1], icons),
    match(2, 15, "2026-12-28T14:30:00Z", [teams[2], teams[3]], null, icons),
    match(3, 16, "2027-01-09T14:30:00Z", [teams[1], teams[2]], null, icons),
  ];
  await page.route(
    "https://api.openligadb.de/**",
    answer(({ pathname }) => {
      if (!/\/bl1(\/|$)/.test(pathname)) return [];
      return pathname.startsWith("/getbltable")
        ? teams.map((name, index) => ({
            ...team(name, icons),
            matches: 15,
            won: 10 - index,
            draw: 2,
            lost: 3 + index,
            goals: 30 - index,
            opponentGoals: 12,
            points: 32 - index * 3,
          }))
        : plan;
    }),
  );
  // No direct JSON request to TheSportsDB may leave the browser. Mock the real same-origin
  // server function transport instead, just like the other TanStack server-function fixtures.
  await page.route("https://www.thesportsdb.com/api/**", (route) => {
    requests.push("DIRECT:" + route.request().url());
    return route.abort();
  });
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    let data: { path?: string } | undefined;
    try {
      data = body
        ? (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: { path?: string } }).data
        : undefined;
    } catch {
      return route.fallback();
    }
    const path = data?.path;
    if (
      typeof path !== "string" ||
      !/^(?:eventsnextleague|eventspastleague|lookuptable|search_all_teams|lookupevent|lookupeventstats)\.php\?/.test(
        path,
      )
    )
      return route.fallback();
    requests.push("/api/v1/json/123/" + path);
    if (!reachable() || !sportsDbAvailable)
      return route.fulfill({ json: { result: null, context: {} } });
    const result = path.startsWith("search_all_teams.php")
      ? {
          teams: [
            {
              strTeam: "FC Köln",
              strTeamAlternate: "1. FC Köln",
              strBadge: "https://r2.thesportsdb.com/images/media/team/badge/koeln.png",
            },
            {
              strTeam: "Freiburg",
              strTeamAlternate: "SC Freiburg",
              strBadge: "https://r2.thesportsdb.com/images/media/team/badge/freiburg.png",
            },
          ],
        }
      : sportsDbMatch && path === "eventsnextleague.php?id=4335"
        ? {
            events: [
              {
                idEvent: "99001",
                strHomeTeam: "Test Heim",
                strAwayTeam: "Test Gast",
                strLeague: "La Liga",
                strTimestamp: "2026-12-28T17:00:00Z",
                strStatus: "NS",
              },
            ],
          }
        : { events: null, table: null, eventstats: null };
    return route.fulfill({ json: { result, context: {} } });
  });
  await page.route("https://r2.thesportsdb.com/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: crest, headers }),
  );
  await page.route("https://wappen.test/**", (route) =>
    route.request().url().includes("kaputt")
      ? route.fulfill({ status: 404, body: "" })
      : route.fulfill({ contentType: "image/svg+xml", body: crest, headers }),
  );
  return requests;
}

const day = (page: Page) => page.getByRole("navigation", { name: "Tage" });
const card = (page: Page, name: string) => page.getByRole("region", { name });

test("matches are grouped by day and league and open their details", async ({ member: page }) => {
  await sportsSources(page);
  await page.goto("/sports");
  await expect(day(page).locator("[aria-current]")).toHaveText("Heute");
  const league = card(page, "Bundesliga 15. Spieltag");
  // Angesetzt und angepfiffen, aber von der Quelle nicht als laufend gemeldet.
  await expect(league.getByRole("link", { name: /Freiburg .*Köln/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Live/ })).toHaveCount(0);

  await day(page).getByRole("button", { name: "Gestern" }).click();
  await expect(page).toHaveURL(/tag=2026-12-27$/);
  await league.getByRole("link", { name: /Bayern München 2 ?: ?1 Dortmund/ }).click();
  await expect(page).toHaveURL(/\/match\/1\?comp=bl1&season=2026$/);
  await expect(page.getByText("Musterfrau 12'", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zurück", exact: true }).click();
  await expect(day(page).locator("[aria-current]")).toHaveText("Gestern");
});

test("an empty day leads to the closest matches", async ({ member: page }) => {
  await sportsSources(page);
  await page.goto("/sports?tag=2027-01-02");
  await expect(
    page.getByRole("heading", {
      name: "Samstag, 2. Januar 2027: keine bestätigten Spiele in den verfügbaren Spielplänen",
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Danach: Sa 9. Jan. 2027" }).click();
  await expect(card(page, "Bundesliga 16. Spieltag").getByRole("link")).toHaveCount(2);
});

test("a favorite chosen in the table leads the match list", async ({ member: page }) => {
  await sportsSources(page);
  await page.goto("/sports");
  await card(page, "Bundesliga 15. Spieltag")
    .getByRole("link", { name: "Bundesliga 15. Spieltag" })
    .click();
  await expect(page).toHaveURL(/\/football\?liga=bl1$/);
  const table = page.getByRole("table");
  await expect(table.getByRole("row")).toHaveCount(5);
  await page.getByRole("button", { name: "SC Freiburg als Lieblingsteam merken" }).click();
  // Ein kalter Entwicklungsserver lädt die Seite einmal neu, dann ist die Ansicht wieder „Kurz“.
  await expect(async () => {
    await page.getByRole("button", { name: "Vollständig" }).click();
    await expect(table.getByRole("columnheader", { name: "Siege" })).toBeVisible({
      timeout: 2_000,
    });
  }).toPass();
  // Die Tabelle scrollt in sich, die Seite bleibt so breit wie der Bildschirm.
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.goto("/sports");
  await expect(card(page, "Lieblingsteams").getByRole("link", { name: /Freiburg/ })).toBeVisible();
});

test("missing and broken crests are filled from the league's team list", async ({
  member: page,
}) => {
  const requests = await sportsSources(page, {
    icons: {
      [teams[0]]: "https://wappen.test/bayern.svg",
      [teams[1]]: "http://wappen.test/dortmund.svg",
      [teams[2]]: "https://wappen.test/kaputt.svg",
    },
  });
  await page.goto("/football");
  const crestOf = (name: string) =>
    page.getByRole("row", { name: new RegExp(name) }).locator("img.alo-sports-badge");
  await expect(crestOf("Bayern München")).toHaveAttribute("src", "https://wappen.test/bayern.svg");
  await expect(crestOf("Dortmund")).toHaveAttribute("src", "https://wappen.test/dortmund.svg");
  await expect(crestOf("Freiburg")).toHaveAttribute("src", /thesportsdb.*freiburg\.png\/tiny$/);
  await expect(crestOf("Köln")).toHaveAttribute("src", /thesportsdb.*koeln\.png\/tiny$/);
  expect(requests.filter((url) => url.includes("search_all_teams"))).toHaveLength(1);
});

test("unreachable sources are named and can be tried again", async ({ member: page }) => {
  let online = false;
  await sportsSources(page, { reachable: () => online });
  await page.goto("/sports");
  await expect(
    page.getByRole("heading", { name: "Die Spielpläne sind gerade nicht erreichbar" }),
  ).toBeVisible();
  online = true;
  await page.getByRole("button", { name: "Erneut versuchen" }).click();
  await expect(card(page, "Bundesliga 15. Spieltag")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("TheSportsDB results arrive through the same-origin server function, never direct browser JSON", async ({
  member: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const requests = await sportsSources(page, { sportsDbMatch: true });
  await open(page, "/sports");
  await expect(
    card(page, "La Liga").getByRole("link", { name: /Test Heim .*Test Gast/ }),
  ).toBeVisible();
  expect(requests.some((url) => url.includes("eventsnextleague.php?id=4335"))).toBe(true);
  expect(requests.filter((url) => url.startsWith("DIRECT:"))).toHaveLength(0);
});

test("incomplete provider results are clearly labelled, not asserted as no match", async ({
  member: page,
}) => {
  await sportsSources(page, { sportsDbAvailable: false });
  await open(page, "/sports?tag=2027-01-02");
  await expect(
    page.getByRole("heading", { name: /keine bestätigten Spiele in den verfügbaren Spielplänen/ }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("Gerade nicht vollständig erreichbar");
});

test.describe("public first visit", () => {
  test.use({ newcomer: true });
  test("Sports and Marketplace keep their introduction voluntary and never block the page", async ({
    guest: page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => localStorage.setItem("alo-film-seen-v1", "1"));
    await sportsSources(page);
    await open(page, "/sports");
    const sportsIntro = page.getByRole("region", { name: "Alo Sports kurz erklärt" });
    await expect(sportsIntro).toBeVisible();
    await expect(day(page).locator("[aria-current]")).toHaveText("Heute");
    await page.waitForTimeout(1200);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await day(page).getByRole("button", { name: "Gestern" }).click();
    await expect(page).toHaveURL(/tag=2026-12-27$/);
    await sportsIntro.getByText("Alo Sports kurz erklärt", { exact: true }).click();
    await expect(sportsIntro.getByText("Spiele, Ergebnisse und Tabellen.")).toBeVisible();
    await sportsIntro.getByRole("button", { name: "Verstanden" }).click();
    await expect(sportsIntro).toHaveCount(0);
    await page.reload();
    await expect(day(page)).toBeVisible();
    await expect(sportsIntro).toHaveCount(0);

    await open(page, "/football");
    const footballIntro = page.getByRole("region", { name: "Fußball kurz erklärt" });
    await expect(footballIntro).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await open(page, "/marketplace");
    const marketIntro = page.getByRole("region", { name: "Marketplace kurz erklärt" });
    await expect(marketIntro).toBeVisible();
    await page.waitForTimeout(1200);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await marketIntro.getByText("Marketplace kurz erklärt", { exact: true }).click();
    await expect(marketIntro.getByText("Entdecke Apps und füge sie Alo hinzu.")).toBeVisible();
    await marketIntro.getByRole("button", { name: "Verstanden" }).click();
    await expect(marketIntro).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Zur Anmeldung" })).toBeVisible();
  });
});
