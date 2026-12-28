import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildPhotoFen,
  EMPTY_PLACEMENT,
  encodePlacement,
  parsePhotoReply,
  parsePlacement,
  readEngineLine,
  START_PLACEMENT,
} from "../src/lib/chess-photo-analysis.ts";

test("photo positions roundtrip and never invent historical rights", () => {
  assert.equal(encodePlacement(parsePlacement(START_PLACEMENT)), START_PLACEMENT);
  assert.equal(buildPhotoFen(parsePlacement(START_PLACEMENT), "b"), START_PLACEMENT + " b - - 0 1");
  assert.deepEqual(
    parsePhotoReply("```text\n" + START_PLACEMENT + "\n```"),
    parsePlacement(START_PLACEMENT),
  );
  assert.throws(() => parsePhotoReply(START_PLACEMENT + "\ngo infinite"));
  assert.throws(() => parsePlacement("8/8/8/8/8/8/8/9"));
});
test("rejects positions where the engine cannot search safely", () => {
  assert.throws(() => buildPhotoFen(parsePlacement(EMPTY_PLACEMENT), "w"));
  assert.throws(() => buildPhotoFen(parsePlacement("8/8/8/8/8/8/4k3/4K3"), "w"));
  assert.throws(() => buildPhotoFen(parsePlacement("P6k/8/8/8/8/8/8/K7"), "w"));
  assert.throws(() => buildPhotoFen(parsePlacement("7k/7R/8/8/8/8/8/K7"), "w"));
  assert.equal(
    buildPhotoFen(parsePlacement("7k/7R/8/8/8/8/8/K7"), "b"),
    "7k/7R/8/8/8/8/8/K7 b - - 0 1",
  );
});
test("engine output is parsed as text, not executed or fabricated", () => {
  assert.deepEqual(readEngineLine("info depth 15 score cp -32 pv e2e4 e7e5"), {
    depth: 15,
    score: "-0.32",
    variation: "e2e4 e7e5",
  });
  assert.deepEqual(readEngineLine("info depth 7 score mate 1 pv f7g7"), {
    depth: 7,
    score: "+Matt 1",
    variation: "f7g7",
  });
  assert.deepEqual(readEngineLine("bestmove f7g7"), { move: "f7g7" });
  assert.deepEqual(readEngineLine("bestmove (none)"), { move: "Kein legaler Zug" });
  assert.deepEqual(readEngineLine("bestmove <script>"), {});
});
test("actual pinned Stockfish wasm solves a mate in one", async (t) => {
  // The upstream browser/Node bundle is CommonJS, whereas Alo is ESM.
  // Run the exact vendored bytes in an isolated CommonJS package.
  const engineDir = mkdtempSync(join(tmpdir(), "alo-stockfish-"));
  t.after(() => rmSync(engineDir, { recursive: true, force: true }));
  writeFileSync(join(engineDir, "package.json"), '{"type":"commonjs"}');
  for (const file of ["stockfish-19-lite-single.js", "stockfish-19-lite-single.wasm"]) {
    copyFileSync(join("public/stockfish", file), join(engineDir, file));
  }
  const process = spawn(
    globalThis.process.execPath,
    [join(engineDir, "stockfish-19-lite-single.js")],
    {
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const result = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      process.kill();
      reject(new Error("Stockfish timeout"));
    }, 15000);
    let output = "",
      started = false,
      searching = false;
    const finish = (error?: Error) => {
      clearTimeout(timeout);
      process.kill();
      if (error) reject(error);
      else resolve(output);
    };
    process.on("error", finish);
    let stderr = "";
    process.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    process.on("exit", (code) =>
      finish(new Error(`Stockfish exited early (${code}): ${stderr.slice(-1000)}`)),
    );
    process.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
      if (output.includes("uciok") && !started) {
        started = true;
        process.stdin.write("isready\n");
      }
      if (output.includes("readyok") && !searching) {
        searching = true;
        process.stdin.write("position fen 7k/5Q2/6K1/8/8/8/8/8 w - - 0 1\ngo depth 8\n");
      }
      if (/bestmove [a-h][1-8][a-h][1-8]/.test(output)) finish();
    });
    process.stdin.write("uci\n");
  });
  assert.match(result, /Stockfish 19 Lite WASM/);
  assert.match(result, /score mate 1/);
  assert.match(result, /bestmove f7g7/);
});
test("photo mode lives outside the sandbox and sends image only after an explicit action", () => {
  const route = readFileSync("src/routes/_authenticated/games.tsx", "utf8");
  const component = readFileSync("src/components/chess/ChessPhotoAnalysis.tsx", "utf8");
  assert.match(route, /Stockfish Fotoanalyse öffnen/);
  assert.match(route, /sandbox="allow-scripts"/);
  assert.match(component, /capture="environment"/);
  assert.match(component, /onClick=\{\(\) => void recognize\(\)\}/);
  assert.match(component, /imageDataUrl: photo/);
  assert.doesNotMatch(component, /localStorage|sessionStorage/);
});
