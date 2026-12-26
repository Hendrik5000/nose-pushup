import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const profile = readFileSync("src/routes/_authenticated/profile-page-impl.tsx", "utf8");

test("control settings describe both effects and preserve independent controls", () => {
  const controls = profile.slice(
    profile.indexOf('case "controls":'),
    profile.indexOf('case "privacy":'),
  );
  assert.match(controls, /title="Feedback"/);
  assert.match(
    controls,
    /label="Sound"[\s\S]*?description="[\s\S]*?onToggle=\{props\.onToggleSound\}/,
  );
  assert.match(
    controls,
    /label="Vibration"[\s\S]*?description="[\s\S]*?onToggle=\{props\.onToggleHaptics\}/,
  );
  assert.match(controls, /<FeedbackPreview enabled=\{props\.soundOn \|\| props\.hapticsOn\}/);
  assert.match(profile, /aria-describedby=\{description \? descriptionId : undefined\}/);
});

test("feedback preview requires an enabled effect and never saves settings", () => {
  const preview = profile.slice(
    profile.indexOf("function FeedbackPreview"),
    profile.indexOf("function ToggleRow"),
  );
  assert.match(preview, /type="button"\s+disabled=\{!enabled\}/);
  assert.match(preview, /if \(!enabled\) return;\s+feedbackSuccess\(\)/);
  assert.match(preview, /role="status"/);
  assert.match(preview, /Test angefordert/);
  assert.doesNotMatch(preview, /saveSetting|setSoundEnabled|setHapticsEnabled|supabase/);
});
