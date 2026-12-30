import { open } from "./checks";
import { fillAccount } from "./filled-account";
import { expect, test } from "./fixtures";

// An old or mistyped address opens the page as usual. The router keeps what a page does not name.
for (const [path, title] of [
  ["/tools?studio=nothing&tool=nothing", "Werkzeuge"],
  ["/sports?tag=yesterday", "Alo Sports"],
  ["/calisthenics?path=nothing", "Calisthenics"],
  ["/settings/apps/games?game=nothing", "Spiele"],
  ["/games?game=nothing", "Spiele"],
  [
    `/match/not-real?season=${encodeURIComponent(JSON.stringify({ toString: null, valueOf: null }))}`,
    "Spieldetails",
  ],
])
  test(`${path} opens as if nothing had been added`, async ({ member: page }) => {
    (await fillAccount(page)).postfach_items = [];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await open(page, path);
    await expect(page.locator("h1").first()).toContainText(title);
    expect(errors).toEqual([]);
  });

test("a plan in the address keeps to its bounds", async ({ member: page }) => {
  (await fillAccount(page)).postfach_items = [];
  await open(page, "/workout/pushup?sets=99&reps=12");
  await expect(page.getByRole("main")).not.toContainText("99");
});
