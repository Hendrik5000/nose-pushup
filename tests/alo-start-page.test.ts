import { test } from "node:test";
import assert from "node:assert/strict";
import { getAloStartPage, getAloStartRedirect, saveAloStartPage } from "../src/lib/alo-start-page";
import { GTA6_DEFAULT_HOME_STORAGE_KEY, scopeGta6Storage } from "../src/lib/gta6-progress";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}
test("Mira opens by default but explicit Dashboard links and other routes stay intact", () => {
  assert.equal(getAloStartPage(null), "mira");
  assert.equal(getAloStartRedirect("/", "", "mira"), "/ai");
  assert.equal(getAloStartRedirect("/", "?view=dashboard", "mira"), null);
  assert.equal(getAloStartRedirect("/training", "", "mira"), null);
  assert.equal(getAloStartRedirect("/", "", "dashboard"), null);
  assert.equal(getAloStartRedirect("/", "", "gta6"), "/gta6");
});
test("previous explicit choices are honored and a new choice stays scoped to the same account", () => {
  const storage = memoryStorage();
  const first = scopeGta6Storage(storage, "first");
  const second = scopeGta6Storage(storage, "second");
  first?.setItem(GTA6_DEFAULT_HOME_STORAGE_KEY, "on");
  assert.equal(getAloStartPage(first), "gta6");
  assert.equal(getAloStartPage(second), "mira");
  first?.setItem(GTA6_DEFAULT_HOME_STORAGE_KEY, "off");
  assert.equal(getAloStartPage(first), "dashboard");
  assert.equal(saveAloStartPage(first, "mira"), true);
  assert.equal(getAloStartPage(first), "mira");
  assert.equal(saveAloStartPage(null, "dashboard"), false);
});
