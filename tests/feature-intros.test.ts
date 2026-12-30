import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ALO_FILM, filmSeen, markFilmSeen } from "../src/lib/alo-film";
import { ALO_TOOLS, type AloToolId } from "../src/lib/alo-tools";
import {
  INTRO_PAGES,
  introForPage,
  introForTool,
  introKey,
  markIntro,
  readIntros,
  setIntros,
  wantsIntro,
} from "../src/lib/feature-intros";
import { getTutorial } from "../src/lib/tutorials";

function store(first: Record<string, string> = {}) {
  const rows = new Map(Object.entries(first));
  return {
    getItem: (key: string) => rows.get(key) ?? null,
    setItem: (key: string, value: string) => void rows.set(key, value),
  };
}
const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("every app of the library and every tool introduces itself", () => {
  const shell = read("components/alo/AloMobileShell.tsx");
  const pages = [...shell.matchAll(/href: "(\/[a-z0-9-]*)"/g)].map(([, href]) => href);
  assert.ok(pages.length > 10);
  assert.deepEqual(
    pages.filter((page) => page !== "/" && !introForPage(page)),
    [],
  );
  const intros = [
    ...INTRO_PAGES.map((page) => introForPage(page)!),
    ...(Object.keys(ALO_TOOLS) as AloToolId[]).map(introForTool),
  ];
  assert.equal(new Set(intros.map(({ id }) => id)).size, intros.length);
  for (const { id, title, points, tour } of intros) {
    assert.ok(title && points.length >= 1 && points.length <= 3, id);
    for (const point of points) assert.ok(point.length <= 70, `${id}: ${point}`);
    if (tour) assert.ok(getTutorial(tour), id);
  }
});

test("pages in the middle of something stay without an introduction", () => {
  for (const path of ["/workout/push-up", "/battle/abc", "/admin", "/match/1"])
    assert.equal(introForPage(path), null, path);
  assert.equal(introForPage("/health/")?.id, "health");
});

test("each introduction comes once for each account and can be switched off and on", () => {
  const storage = store();
  assert.ok(wantsIntro(storage, "a", "health"));
  markIntro(storage, "a", "health");
  markIntro(storage, "a", "health");
  assert.deepEqual(readIntros(storage, "a"), { seen: ["health"], off: false });
  assert.ok(wantsIntro(storage, "a", "run"));
  assert.ok(wantsIntro(storage, "b", "health"));
  setIntros(storage, "a", false);
  assert.equal(wantsIntro(storage, "a", "run"), false);
  setIntros(storage, "a", true);
  assert.ok(wantsIntro(storage, "a", "health"), "switched on again, all come once more");
  assert.deepEqual(readIntros(store({ [introKey("a")]: "{broken" }), "a"), {
    seen: [],
    off: false,
  });
});

test("the film is short, comes once and never blocks where nothing can be stored", () => {
  const seconds = ALO_FILM.reduce((sum, part) => sum + part.seconds, 0);
  assert.ok(seconds <= 35, `${seconds} s`);
  const storage = store();
  assert.equal(filmSeen(storage), false);
  markFilmSeen(storage);
  assert.equal(filmSeen(storage), true);
  const closed = () => {
    throw new Error("closed");
  };
  assert.equal(filmSeen({ getItem: closed }), true);
  assert.doesNotThrow(() => markFilmSeen({ setItem: closed }));
});

test("everything that moves asks for the wish for less motion", () => {
  for (const file of ["components/film/scenes.css", "components/film/film.css"]) {
    const css = read(file);
    const calm = css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference)"));
    assert.doesNotMatch(calm, /animation:/, file);
    assert.match(css, /html:not\(\[data-alo-motion="reduced"\]\)/, file);
  }
});
