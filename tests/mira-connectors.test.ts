import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { getMiraConnectors } from "../src/lib/mira-connectors.ts";

test("GitHub and devices never pretend a live connection, Notion is unimplemented", () => {
  const sources = getMiraConnectors({ trainingGranted: false, nexusRoomCount: 0 });
  for (const id of ["github", "devices"])
    assert.equal(sources.find((s) => s.id === id)?.availability, "unknown");
  const notion = sources.find((s) => s.id === "notion");
  assert.equal(notion?.availability, "not-implemented");
  assert.equal(notion?.status, "Noch nicht verbunden");
  assert.match(notion!.detail, /serverseitige Autorisierung/);
});

test("data-source statuses reflect only known local grants and configured provider count", () => {
  const sources = getMiraConnectors({
    trainingGranted: true,
    nexusRoomCount: 2,
    readyProviderCount: 1,
  });
  assert.equal(sources.find((s) => s.id === "health")?.status, "Freigegeben");
  assert.equal(sources.find((s) => s.id === "nexus")?.status, "2 Raumfreigaben");
  assert.equal(sources.find((s) => s.id === "providers")?.status, "1 konfiguriert");
  assert.doesNotMatch(JSON.stringify(sources), /token=|password=|secret=/i);
  const none = getMiraConnectors({
    trainingGranted: false,
    nexusRoomCount: NaN,
    readyProviderCount: 0,
  });
  assert.equal(none.find((s) => s.id === "nexus")?.status, "Nicht freigegeben");
  assert.equal(none.find((s) => s.id === "providers")?.status, "Kein aktiver Anbieter");
});

test("selection opens only existing integration controls; no fetch or direct mutation in catalogue", () => {
  const ui = readFileSync(
    new URL("../src/components/mira/MiraConnectorCatalog.tsx", import.meta.url),
    "utf8",
  );
  assert.match(ui, /key=\{userId\}/);
  assert.match(ui, /selected === "github"[\s\S]*?<MiraGithubRepository/);
  assert.match(ui, /isContext && userId[\s\S]*?<MiraContextControls userId=/);
  assert.match(ui, /to="\/mira-devices"/);
  assert.match(ui, /to="\/settings\/apps\/\$appId"[\s\S]*?search=\{\{ from: "\/ai" \}\}/);
  assert.doesNotMatch(ui, /fetch\(|useEffect|saveMiraGrants\(|supabase|localStorage/);
});
