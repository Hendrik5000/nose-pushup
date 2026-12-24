export type MazeLevel = Readonly<{
  name: string;
  rows: readonly string[];
}>;
export type MazePosition = Readonly<{ row: number; column: number }>;
const directions = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] } as const;
export type MazeDirection = keyof typeof directions;
const key = (position: MazePosition) => `${position.row},${position.column}`;

export function inspectMazeRows(input: unknown) {
  if (
    !Array.isArray(input) ||
    input.length < 4 ||
    input.length > 11 ||
    input.some((row) => typeof row !== "string")
  )
    throw new Error("Ein Level braucht 4 bis 11 Reihen.");
  const rows = input as string[];
  const width = rows[0].length;
  if (
    width < 4 ||
    width > 11 ||
    rows.some((row) => row.length !== width || !/^[#.SGC]+$/.test(row))
  )
    throw new Error("Das Spielfeld muss rechteckig sein; nur # . S G C sind erlaubt.");
  const starts: MazePosition[] = [],
    goals: MazePosition[] = [],
    coins: MazePosition[] = [];
  rows.forEach((row, r) =>
    Array.from(row).forEach((cell, c) => {
      if (cell === "S") starts.push({ row: r, column: c });
      if (cell === "G") goals.push({ row: r, column: c });
      if (cell === "C") coins.push({ row: r, column: c });
    }),
  );
  if (starts.length !== 1 || goals.length !== 1 || coins.length > 12)
    throw new Error(
      "Ein Level braucht genau einen Start, ein Ziel und höchstens zwölf Sammelobjekte.",
    );
  const visited = new Set<string>(),
    queue = [starts[0]];
  while (queue.length) {
    const current = queue.shift()!;
    if (visited.has(key(current))) continue;
    visited.add(key(current));
    if (key(current) === key(goals[0])) continue;
    for (const [dr, dc] of Object.values(directions)) {
      const next = { row: current.row + dr, column: current.column + dc };
      const cell = rows[next.row]?.[next.column];
      if (cell && cell !== "#" && !visited.has(key(next))) queue.push(next);
    }
  }
  if (!visited.has(key(goals[0])) || coins.some((coin) => !visited.has(key(coin))))
    throw new Error("Das Ziel und alle Sammelobjekte müssen erreichbar sein.");
  return {
    rows: Object.freeze([...rows]),
    start: starts[0],
    goal: goals[0],
    coins: Object.freeze(coins),
    width,
  };
}

export type MazeState = Readonly<{
  position: MazePosition;
  collected: readonly string[];
  steps: number;
  won: boolean;
  status: string;
}>;
export function startMaze(level: MazeLevel): MazeState {
  const maze = inspectMazeRows(level.rows);
  return {
    position: maze.start,
    collected: [],
    steps: 0,
    won: false,
    status: "Finde den Weg zum Ziel.",
  };
}
export function moveMaze(level: MazeLevel, state: MazeState, direction: MazeDirection): MazeState {
  if (state.won) return state;
  const [dr, dc] = directions[direction];
  const next = { row: state.position.row + dr, column: state.position.column + dc };
  const cell = level.rows[next.row]?.[next.column];
  if (!cell || cell === "#") return { ...state, status: "Hier ist eine Wand." };
  const id = key(next);
  const collected =
    cell === "C" && !state.collected.includes(id) ? [...state.collected, id] : state.collected;
  const count = level.rows.join("").split("C").length - 1;
  if (cell === "G" && collected.length < count)
    return { ...state, status: "Sammle zuerst alle Objekte." };
  return {
    position: next,
    collected,
    steps: state.steps + 1,
    won: cell === "G",
    status:
      cell === "G"
        ? "Level geschafft!"
        : collected.length !== state.collected.length
          ? "Objekt eingesammelt!"
          : "Weiter zum Ziel.",
  };
}
