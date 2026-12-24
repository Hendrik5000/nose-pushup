import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (file: string) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
test("Sports, GTA Hub and Training use one native disclosure header without fake ARIA state", () => {
  const component = read("src/components/alo/AloDisclosureSummary.tsx");
  assert.match(component, /<summary className=/);
  assert.match(component, /aria-hidden="true"/);
  assert.doesNotMatch(component, /aria-expanded|role="button"|onClick=/);
  assert.match(
    read("src/components/FootballMatchStats.tsx"),
    /<AloDisclosureSummary title="Spielstatistiken"/,
  );
  assert.match(
    read("src/components/gta/Gta6Home.tsx"),
    /<AloDisclosureSummary title="Verpassbare Inhalte" meta=\{warnings.length\}/,
  );
  assert.match(
    read("src/components/TrainingStudio.tsx"),
    /<AloDisclosureSummary title="Trainingsstudio"/,
  );
});
test("shared open marker follows native details, minimum touch area and reduced motion", () => {
  const styles = read("src/components/alo/alo-disclosure-summary.css");
  assert.match(styles, /min-height: 44px/);
  assert.match(
    styles,
    /details\[open\] > summary.alo-disclosure-summary > .alo-disclosure-chevron/,
  );
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.match(styles, /focus-visible/);
  assert.doesNotMatch(read("src/alo-football-stats.css"), /\[open\] summary span/);
  assert.doesNotMatch(read("src/components/gta/gta-overview.css"), /\[open\] > summary svg/);
});
