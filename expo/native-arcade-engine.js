import {
  chance,
  isArcadeGame,
  logicRows,
  memoryPoints,
  oddPoints,
  quizOf,
  reactPoints,
  sumOf,
  sumPoints,
  timingPoints,
} from "./arcade";

const finite = (n) => typeof n === "number" && Number.isFinite(n);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const duration = 30000;

/** Deterministic game rules from Web arcade; no persistence or provider action. */
export function createNativeArcadeEngine(game, seed, startedAt) {
  if (!isArcadeGame(game) || typeof seed !== "string" || seed.length > 60 || !finite(startedAt))
    throw Error("Ungültiges Spiel");
  let s = { game, phase: "playing", score: null },
    last = startedAt;
  let waits = [],
    speeds = [],
    sequence = [],
    questions = [],
    random;
  const replace = (patch) => {
    s = { ...s, ...patch };
  };
  const finish = (score) => replace({ phase: "done", score: Math.round(clamp(score, 0, 100)) });
  const newOdd = (found) => {
    const wide = Math.min(6, 2 + Math.floor(found / 3));
    return {
      wide,
      odd: Math.floor(random() * wide * wide),
      turn: Math.floor(random() * 360),
      off: Math.max(0.05, 0.2 - found * 0.009),
    };
  };
  if (game === "react") {
    const next = chance("react " + seed);
    waits = Array.from({ length: 3 }, () => 1200 + next() * 2600);
    replace({ phase: "wait", times: [], deadline: startedAt + waits[0], litAt: null });
  } else if (game === "timing") {
    const next = chance("timing " + seed);
    speeds = Array.from({ length: 3 }, (_, i) => 1500 - i * 260 - next() * 250);
    replace({ phase: "swing", stops: [], start: startedAt, position: 0 });
  } else if (game === "memory") {
    const next = chance("memory " + seed);
    sequence = Array.from({ length: 10 }, () => Math.floor(next() * 4));
    replace({ phase: "show", length: 3, shown: 0, typed: 0, lit: null, deadline: startedAt + 260 });
  } else if (game === "sums") {
    random = chance("sums " + seed);
    replace({
      right: 0,
      task: sumOf(chance("sums start " + seed), 0),
      typed: "",
      until: startedAt + duration,
      left: 30,
    });
  } else if (game === "odd") {
    random = chance("odd " + seed);
    replace({ found: 0, board: newOdd(0), until: startedAt + duration, left: 30 });
  } else {
    questions = game === "quiz" ? quizOf(seed) : logicRows(seed);
    replace({ turn: 0, right: 0, picked: null, question: questions[0] });
  }
  function time(now) {
    if (!finite(now) || now < last) return false;
    last = now;
    return true;
  }
  function timed(now) {
    if (game !== "sums" && game !== "odd") return false;
    const left = Math.max(0, Math.ceil((s.until - now) / 1000));
    if (left !== s.left) replace({ left });
    if (left === 0) {
      finish(game === "sums" ? sumPoints(s.right) : oddPoints(s.found));
      return true;
    }
    return false;
  }
  function tick(now) {
    if (s.phase === "done" || s.phase === "cancelled" || !time(now)) return s;
    if (timed(now)) return s;
    if (game === "react" && s.phase === "wait" && now >= s.deadline) {
      // Lit time is when the frame really changes, not a delayed deadline.
      replace({ phase: "go", litAt: now });
    } else if (game === "timing" && s.phase === "swing") {
      const way = ((now - s.start) / speeds[s.stops.length]) % 2;
      const position = way > 1 ? 2 - way : way;
      if (position !== s.position) replace({ position });
    } else if (game === "memory" && s.phase === "show" && now >= s.deadline) {
      // Do not skip cues when JS was delayed; each lamp remains visibly shown.
      if (s.lit === null) replace({ lit: sequence[s.shown], deadline: now + 460 });
      else if (s.shown + 1 === s.length) replace({ phase: "input", lit: null, shown: s.length });
      else replace({ lit: null, shown: s.shown + 1, deadline: now + 260 });
    }
    return s;
  }
  function action(event, now, value) {
    if (s.phase === "done" || s.phase === "cancelled" || !time(now)) return s;
    if (timed(now)) return s;
    if (game === "react" && event === "tap") {
      if (s.phase === "shown") {
        if (s.times.length === 3) finish(reactPoints(s.times));
        else replace({ phase: "wait", deadline: now + waits[s.times.length], litAt: null });
      } else if (s.phase === "wait" || s.phase === "go") {
        const elapsed = s.phase === "go" ? Math.round(now - s.litAt) : 999;
        replace({ phase: "shown", times: [...s.times, elapsed] });
      }
    } else if (game === "timing" && event === "tap") {
      if (s.phase === "held") {
        if (s.stops.length === 3) finish(timingPoints(s.stops));
        else replace({ phase: "swing", start: now, position: 0 });
      } else if (s.phase === "swing")
        replace({ phase: "held", stops: [...s.stops, Math.abs(s.position - 0.5) * 2] });
    } else if (
      game === "memory" &&
      event === "pad" &&
      s.phase === "input" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value < 4
    ) {
      if (sequence[s.typed] !== value) finish(memoryPoints(s.length === 3 ? 0 : s.length - 1));
      else if (s.typed + 1 < s.length) replace({ typed: s.typed + 1 });
      else if (s.length === sequence.length) finish(memoryPoints(s.length));
      else
        replace({
          phase: "show",
          length: s.length + 1,
          shown: 0,
          typed: 0,
          lit: null,
          deadline: now + 260,
        });
    } else if (game === "sums" && event === "answer" && typeof value === "string") {
      const typed = value.replace(/\D/g, "").slice(0, 4);
      if (typed && Number(typed) === s.task.result) {
        const right = s.right + 1;
        replace({ right, task: sumOf(random, right), typed: "" });
      } else replace({ typed });
    } else if (game === "sums" && event === "skip")
      replace({ task: sumOf(random, s.right), typed: "" });
    else if (
      game === "odd" &&
      event === "pad" &&
      Number.isInteger(value) &&
      value >= 0 &&
      value < s.board.wide ** 2
    ) {
      if (value === s.board.odd) {
        const found = s.found + 1;
        replace({ found, board: newOdd(found) });
      }
    } else if ((game === "quiz" || game === "logic") && s.phase === "playing") {
      if (
        event === "pick" &&
        s.picked === null &&
        Number.isInteger(value) &&
        value >= 0 &&
        value < s.question.answers.length
      )
        replace({ picked: value, right: s.right + (value === s.question.right ? 1 : 0) });
      else if (event === "next" && s.picked !== null) {
        if (s.turn === questions.length - 1) finish((s.right * 100) / questions.length);
        else replace({ turn: s.turn + 1, picked: null, question: questions[s.turn + 1] });
      }
    }
    return s;
  }
  return Object.freeze({
    snapshot: () => s,
    tick,
    action,
    cancel() {
      if (s.phase !== "done") replace({ phase: "cancelled", score: null });
      return s;
    },
  });
}
