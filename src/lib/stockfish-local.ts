import { readEngineLine, type EngineResult } from "./chess-photo-analysis";

export function analyzeStockfish(
  fen: string,
  onUpdate: (result: EngineResult) => void,
  onError: (message: string) => void,
): () => void {
  let worker: Worker;
  try {
    worker = new Worker("/stockfish/stockfish-19-lite-single.js");
  } catch {
    onError("Stockfish konnte auf diesem Gerät nicht gestartet werden.");
    return () => {};
  }
  let phase: "uci" | "ready" | "search" | "done" = "uci";
  let result: EngineResult = { depth: 0, score: "", move: "", variation: "" };
  const stop = () => {
    phase = "done";
    clearTimeout(timeout);
    worker.terminate();
  };
  const fail = (message: string) => {
    if (phase === "done") return;
    stop();
    onError(message);
  };
  const timeout = window.setTimeout(
    () => fail("Stockfish hat nicht rechtzeitig geantwortet. Bitte erneut versuchen."),
    25000,
  );
  worker.onerror = () => fail("Stockfish konnte nicht geladen werden.");
  worker.onmessage = (event: MessageEvent<unknown>) => {
    if (typeof event.data !== "string" || phase === "done") return;
    for (const line of event.data.split(/\r?\n/)) {
      if (line.trim() === "uciok" && phase === "uci") {
        phase = "ready";
        worker.postMessage("setoption name Hash value 16");
        worker.postMessage("isready");
      } else if (line.trim() === "readyok" && phase === "ready") {
        phase = "search";
        worker.postMessage("position fen " + fen);
        worker.postMessage("go movetime 1800");
      } else if (phase === "search") {
        const update = readEngineLine(line);
        if (Object.keys(update).length) {
          result = { ...result, ...update };
          if (update.move) {
            stop();
            onUpdate(result);
            return;
          }
          onUpdate(result);
        }
      }
    }
  };
  worker.postMessage("uci");
  return stop;
}
