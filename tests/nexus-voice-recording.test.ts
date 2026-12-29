import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chooseNexusVoiceMime,
  nexusVoiceFileName,
  NEXUS_VOICE_MAX_BYTES,
  stopNexusVoiceTracks,
} from "../src/lib/nexus-voice-recording";
test("selects only supported audio formats and rejects unsupported payloads", () => {
  assert.equal(
    chooseNexusVoiceMime((t) => t === "audio/mp4"),
    "audio/mp4",
  );
  assert.equal(
    chooseNexusVoiceMime(() => false),
    null,
  );
  assert.equal(nexusVoiceFileName("audio/webm;codecs=opus", 200), "Sprachnachricht.webm");
  assert.equal(nexusVoiceFileName("audio/mp4", 200), "Sprachnachricht.m4a");
  for (const [type, size] of [
    ["text/html", 20],
    ["audio/webm", 0],
    ["audio/webm", NEXUS_VOICE_MAX_BYTES + 1],
    ["audio/webm;bad=html", 1],
  ] as const) {
    assert.equal(nexusVoiceFileName(type, size), null);
  }
});
test("stops every acquired track on cancellation", () => {
  let stopped = 0;
  stopNexusVoiceTracks({
    getTracks: () =>
      [{ stop: () => stopped++ }, { stop: () => stopped++ }] as unknown as MediaStreamTrack[],
  });
  assert.equal(stopped, 2);
  stopNexusVoiceTracks(null);
});
