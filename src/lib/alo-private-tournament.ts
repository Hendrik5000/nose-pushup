import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { scopedStorageKey } from "../integrations/supabase/backendScope";
export type TournamentPlayer = { id: string; name: string };
export type TournamentResult = { matchId: string; winnerId: string };
export type PrivateTournament = {
  id: string;
  name: string;
  players: TournamentPlayer[];
  results: TournamentResult[];
  challenge?: string;
};
export type TournamentMatch = {
  id: string;
  round: number;
  position: number;
  players: [TournamentPlayer | null, TournamentPlayer | null];
  winner: TournamentPlayer | null;
};
export const PRIVATE_TOURNAMENT_CHANGED = "alo-private-tournament-changed";
export const privateTournamentKey = (owner: string) =>
  scopedStorageKey("alo-private-tournaments", owner);
const validName = (x: unknown): x is string =>
  typeof x === "string" &&
  x.trim().length > 0 &&
  x.trim().length <= 60 &&
  !([...x].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || /[<>]/.test(x));
function buildRounds(
  players: TournamentPlayer[],
  results: TournamentResult[],
): TournamentMatch[][] {
  const map = new Map(results.map((result) => [result.matchId, result.winnerId]));
  let candidates: (TournamentPlayer | null)[] = players;
  const rounds: TournamentMatch[][] = [];
  for (let round = 0; candidates.length > 1; round++) {
    const matches: TournamentMatch[] = [];
    for (let i = 0; i < candidates.length; i += 2) {
      const id = `r${round}m${i / 2}`;
      const pair: [TournamentPlayer | null, TournamentPlayer | null] = [
        candidates[i],
        candidates[i + 1],
      ];
      const winner =
        pair[0] && pair[1] ? (pair.find((player) => player?.id === map.get(id)) ?? null) : null;
      matches.push({ id, round, position: i / 2, players: pair, winner });
    }
    rounds.push(matches);
    candidates = matches.map((match) => match.winner);
  }
  return rounds;
}
export function tournamentRounds(tournament: PrivateTournament) {
  return buildRounds(tournament.players, tournament.results);
}
function isTournament(value: unknown): value is PrivateTournament {
  if (!value || typeof value !== "object") return false;
  const t = value as Partial<PrivateTournament>;
  if (
    typeof t.id !== "string" ||
    !t.id ||
    !validName(t.name) ||
    (t.challenge !== undefined && (typeof t.challenge !== "string" || t.challenge.length > 120)) ||
    !Array.isArray(t.players) ||
    ![4, 8].includes(t.players.length) ||
    !Array.isArray(t.results) ||
    t.results.length >= t.players.length
  )
    return false;
  const players = t.players;
  if (
    !players.every((player, i) => player?.id === "p" + i && validName(player.name)) ||
    new Set(players.map((p) => p.name.toLocaleLowerCase("de-DE"))).size !== players.length
  )
    return false;
  const recorded: TournamentResult[] = [];
  for (const result of t.results) {
    if (
      !result ||
      typeof result.matchId !== "string" ||
      typeof result.winnerId !== "string" ||
      recorded.some((r) => r.matchId === result.matchId)
    )
      return false;
    const match = buildRounds(players, recorded)
      .flat()
      .find((m) => m.id === result.matchId);
    if (
      !match ||
      !match.players[0] ||
      !match.players[1] ||
      !match.players.some((p) => p?.id === result.winnerId)
    )
      return false;
    recorded.push(result);
  }
  return true;
}
function assertOwner(userId: string, epoch: number) {
  if (!userId || getAloOwner() !== userId || getAloOwnerEpoch() !== epoch)
    throw Error("Konto gewechselt. Bitte erneut öffnen.");
}
export function readPrivateTournaments(userId: string, epoch: number): PrivateTournament[] {
  assertOwner(userId, epoch);
  const rows: unknown = JSON.parse(
    window.localStorage.getItem(privateTournamentKey(userId)) ?? "[]",
  );
  if (
    !Array.isArray(rows) ||
    rows.length > 20 ||
    !rows.every(isTournament) ||
    new Set(rows.map((t) => t.id)).size !== rows.length
  )
    throw Error("Turniere nicht lesbar; bestehende Daten bleiben unverändert.");
  return rows;
}
function save(userId: string, epoch: number, rows: PrivateTournament[]) {
  assertOwner(userId, epoch);
  window.localStorage.setItem(privateTournamentKey(userId), JSON.stringify(rows));
  window.dispatchEvent(new Event(PRIVATE_TOURNAMENT_CHANGED));
  return rows;
}
export function createPrivateTournament(
  userId: string,
  epoch: number,
  name: string,
  playerNames: string[],
  challenge = "",
) {
  const rows = readPrivateTournaments(userId, epoch);
  if (rows.length >= 20)
    throw Error("20 Turniere gespeichert. Bei Bedarf ein altes Turnier ausdrücklich entfernen.");
  if (!validName(name) || ![4, 8].includes(playerNames.length) || !playerNames.every(validName))
    throw Error("Turniername und 4 oder 8 Teilnehmer eingeben.");
  if (challenge.length > 120) throw Error("Aufgabe zu lang.");
  const players = playerNames.map((name, i) => ({ name: name.trim(), id: "p" + i }));
  if (new Set(players.map((p) => p.name.toLocaleLowerCase("de-DE"))).size !== players.length)
    throw Error("Bitte eindeutige Teilnehmernamen verwenden.");
  if (
    rows.some(
      (t) =>
        t.name.toLocaleLowerCase("de-DE") === name.trim().toLocaleLowerCase("de-DE") &&
        !tournamentRounds(t).at(-1)?.[0]?.winner,
    )
  )
    throw Error("Ein offenes Turnier mit diesem Namen existiert bereits.");
  return save(userId, epoch, [
    {
      id: crypto.randomUUID(),
      name: name.trim(),
      players,
      results: [],
      ...(challenge.trim() ? { challenge: challenge.trim() } : {}),
    },
    ...rows,
  ]);
}
/** No external match or reward is created. Only the organizer's explicitly confirmed local winner advances. */
export function confirmTournamentWinner(
  userId: string,
  epoch: number,
  id: string,
  matchId: string,
  winnerId: string,
  expectedResults: number,
) {
  const rows = readPrivateTournaments(userId, epoch);
  const t = rows.find((t) => t.id === id);
  if (!t || t.results.length !== expectedResults)
    throw Error("Turnier wurde geändert. Ergebnis bitte erneut prüfen.");
  const match = tournamentRounds(t)
    .flat()
    .find((m) => m.id === matchId);
  if (
    !match ||
    match.winner ||
    !match.players[0] ||
    !match.players[1] ||
    !match.players.some((p) => p?.id === winnerId)
  )
    throw Error("Dieses Ergebnis kann noch nicht eingetragen werden.");
  return save(
    userId,
    epoch,
    rows.map((row) =>
      row.id === id ? { ...row, results: [...t.results, { matchId, winnerId }] } : row,
    ),
  );
}
export function undoTournamentWinner(
  userId: string,
  epoch: number,
  id: string,
  expectedResults: number,
) {
  const rows = readPrivateTournaments(userId, epoch);
  const t = rows.find((t) => t.id === id);
  if (!t || !t.results.length || t.results.length !== expectedResults)
    throw Error("Turnier wurde geändert.");
  return save(
    userId,
    epoch,
    rows.map((row) => (row.id === id ? { ...row, results: t.results.slice(0, -1) } : row)),
  );
}
export function removePrivateTournament(userId: string, epoch: number, id: string) {
  const rows = readPrivateTournaments(userId, epoch);
  return save(
    userId,
    epoch,
    rows.filter((t) => t.id !== id),
  );
}
