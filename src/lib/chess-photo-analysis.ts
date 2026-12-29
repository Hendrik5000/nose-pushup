export type ChessPiece = "P" | "N" | "B" | "R" | "Q" | "K" | "p" | "n" | "b" | "r" | "q" | "k" | "";
export type Side = "w" | "b";
export const START_PLACEMENT = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
export const EMPTY_PLACEMENT = "8/8/8/8/8/8/8/8";
export function parsePlacement(input: string): ChessPiece[] {
  const ranks = input.trim().split("/");
  if (ranks.length !== 8) throw new Error("Die Stellung muss acht Reihen enthalten.");
  return ranks.flatMap((rank) => {
    if (!/^[PNBRQKpnbrqk1-8]+$/.test(rank)) throw new Error("Ungültige Figurenzeichen.");
    const expanded = rank.replace(/[1-8]/g, (n) => ".".repeat(Number(n)));
    if (expanded.length !== 8) throw new Error("Jede Reihe muss acht Felder enthalten.");
    return [...expanded].map((p) => (p === "." ? "" : (p as ChessPiece)));
  });
}
export function encodePlacement(board: readonly ChessPiece[]): string {
  if (board.length !== 64 || board.some((p) => p !== "" && !/^[PNBRQKpnbrqk]$/.test(p)))
    throw new Error("Ungültiges Brett.");
  return Array.from({ length: 8 }, (_, r) =>
    board
      .slice(r * 8, r * 8 + 8)
      .map((p) => p || ".")
      .join("")
      .replace(/\.+/g, (m) => String(m.length)),
  ).join("/");
}
export function parsePhotoReply(reply: string): ChessPiece[] {
  const raw = reply
    .trim()
    .replace(/^```(?:json|text)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  // Only an exact placement is accepted; never execute or trust model-provided commands.
  return parsePlacement(raw);
}
export function isSquareAttacked(board: readonly ChessPiece[], square: number, by: Side): boolean {
  const row = Math.floor(square / 8),
    col = square % 8;
  const at = (r: number, c: number) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? board[r * 8 + c] : "");
  const own = (piece: string) => (by === "w" ? piece.toUpperCase() : piece.toLowerCase());
  for (const dc of [-1, 1]) if (at(row + (by === "w" ? 1 : -1), col + dc) === own("p")) return true;
  for (const [dr, dc] of [
    [-2, -1],
    [-2, 1],
    [-1, -2],
    [-1, 2],
    [1, -2],
    [1, 2],
    [2, -1],
    [2, 1],
  ])
    if (at(row + dr, col + dc) === own("n")) return true;
  for (const [dr, dc] of [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ]) {
    for (let d = 1; d < 8; d++) {
      const r = row + dr * d,
        c = col + dc * d;
      if (r < 0 || r >= 8 || c < 0 || c >= 8) break;
      const p = at(r, c);
      if (!p) continue;
      if (p === own("q") || p === own(dr && dc ? "b" : "r") || (d === 1 && p === own("k")))
        return true;
      break;
    }
  }
  return false;
}
export function buildPhotoFen(board: readonly ChessPiece[], side: Side): string {
  if (side !== "w" && side !== "b") throw new Error("Wähle die Seite am Zug.");
  const placement = encodePlacement(board);
  for (const [king, pawn, pattern] of [
    ["K", "P", /^[A-Z]$/],
    ["k", "p", /^[a-z]$/],
  ] as const) {
    if (board.filter((p) => p === king).length !== 1)
      throw new Error("Genau ein König pro Farbe ist erforderlich.");
    if (
      board.filter((p) => pattern.test(p)).length > 16 ||
      board.filter((p) => p === pawn).length > 8
    )
      throw new Error("Zu viele Figuren einer Farbe.");
  }
  if ([...board.slice(0, 8), ...board.slice(56)].some((p) => p === "P" || p === "p"))
    throw new Error("Bauern dürfen nicht auf der ersten oder achten Reihe stehen.");
  const waitingKing = board.indexOf(side === "w" ? "k" : "K");
  if (isSquareAttacked(board, waitingKing, side))
    throw new Error(
      "Der König der Seite, die nicht am Zug ist, steht im Schach. Prüfe Stellung und Zugrecht.",
    );
  // A single photo cannot establish castling, en passant or clocks. Never assume them.
  return placement + " " + side + " - - 0 1";
}
export type EngineResult = { depth: number; score: string; move: string; variation: string };
export function readEngineLine(line: string): Partial<EngineResult> {
  if (/^bestmove\s+(?:\(none\)|0000)(?:\s|$)/.test(line)) return { move: "Kein legaler Zug" };
  const move = /^bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)(?:\s|$)/.exec(line);
  if (move) return { move: move[1] };
  if (!line.startsWith("info ")) return {};
  const depth = /\bdepth (\d+)/.exec(line),
    score = /\bscore (cp|mate) (-?\d+)/.exec(line),
    pv = /\bpv ((?:[a-h][1-8][a-h][1-8][qrbn]?(?: |$))+)/.exec(line);
  if (!depth || !score || !pv) return {};
  const n = Number(score[2]);
  return {
    depth: Number(depth[1]),
    score:
      score[1] === "mate"
        ? n === 0
          ? "Matt"
          : (n > 0 ? "+" : "−") + "Matt " + Math.abs(n)
        : (n > 0 ? "+" : "") + (n / 100).toFixed(2),
    variation: pv[1].trim().split(/\s+/).slice(0, 8).join(" "),
  };
}
