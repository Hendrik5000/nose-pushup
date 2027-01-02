import assert from "node:assert/strict";
import { studyClock, studySeconds } from "./native-study.js";
assert.equal(studySeconds(1000, 2200), 2);
assert.equal(studySeconds(2000, 1000), null);
assert.equal(studySeconds(1000, 86401000), 86400);
assert.equal(studySeconds(1000, 86402000), null);
assert.equal(studyClock(62), "01:02");
assert.equal(studyClock(3601), "60:01");
console.log("Native study elapsed, formatting and bounded clock verified");
