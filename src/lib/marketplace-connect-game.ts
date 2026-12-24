export type ConnectCell = 0 | 1 | 2;
export type ConnectState = Readonly<{
  board: readonly (readonly ConnectCell[])[];
  turn: 1 | 2;
  winner: 0 | 1 | 2;
  draw: boolean;
  winningCells?: readonly string[];
}>;
export function createConnectGame(rows: number, columns: number): ConnectState {
  return {
    board: Array.from({ length: rows }, () => Array<ConnectCell>(columns).fill(0)),
    turn: 1,
    winner: 0,
    draw: false,
  };
}
export function playConnect(state: ConnectState, column: number, target: number): ConnectState {
  if (
    state.winner ||
    state.draw ||
    !Number.isInteger(column) ||
    column < 0 ||
    column >= state.board[0].length ||
    state.board[0][column]
  )
    return state;
  const board = state.board.map((row) => [...row]);
  let row = board.length - 1;
  while (board[row][column]) row--;
  board[row][column] = state.turn;
  let winningCells: string[] = [];
  const won = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ].some(([dr, dc]) => {
    const line = [row + "-" + column];
    for (const sign of [-1, 1]) {
      let r = row + dr * sign,
        c = column + dc * sign;
      while (board[r]?.[c] === state.turn) {
        line.push(r + "-" + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length < target) return false;
    winningCells = line;
    return true;
  });
  return {
    board,
    turn: state.turn === 1 ? 2 : 1,
    winner: won ? state.turn : 0,
    draw: !won && board[0].every(Boolean),
    winningCells,
  };
}
export function chooseConnectMove(state: ConnectState, target: number): number | null {
  if (state.winner || state.draw) return null;
  const center = (state.board[0].length - 1) / 2;
  const columns = state.board[0]
    .map((cell, index) => (cell ? -1 : index))
    .filter((index) => index >= 0)
    .sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
  const immediate = columns.find((col) => playConnect(state, col, target).winner === state.turn);
  if (immediate !== undefined) return immediate;
  const opponent = state.turn === 1 ? 2 : 1;
  const block = columns.find(
    (col) => playConnect({ ...state, turn: opponent }, col, target).winner === opponent,
  );
  return block ?? columns[0] ?? null;
}
