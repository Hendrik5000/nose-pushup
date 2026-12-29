import test from "node:test";
import assert from "node:assert/strict";
import { getAloOwnerEpoch, setAloOwner } from "../src/lib/alo-store.ts";
import {
  createPrivateTournament,
  readPrivateTournaments,
  tournamentRounds,
  confirmTournamentWinner,
  undoTournamentWinner,
  removePrivateTournament,
} from "../src/lib/alo-private-tournament.ts";
test("4-player bracket requires both semifinal winners, supports confirmation and undo", () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "window", {
    value: {
      localStorage: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => data.set(k, v),
      },
      dispatchEvent: () => true,
    },
    configurable: true,
  });
  try {
    setAloOwner("one");
    const epoch = getAloOwnerEpoch();
    const [start] = createPrivateTournament("one", epoch, "Spielabend", ["A", "B", "C", "D"]);
    assert.equal(tournamentRounds(start).at(-1)?.[0].players[0], null);
    assert.throws(() => confirmTournamentWinner("one", epoch, start.id, "r1m0", "p0", 0));
    assert.throws(() => confirmTournamentWinner("one", epoch, start.id, "r0m0", "p3", 0));
    const [semi1] = confirmTournamentWinner("one", epoch, start.id, "r0m0", "p0", 0);
    assert.equal(tournamentRounds(semi1)[1][0].players[0]?.name, "A");
    assert.throws(() => confirmTournamentWinner("one", epoch, start.id, "r0m1", "p2", 0));
    const [semi2] = confirmTournamentWinner("one", epoch, start.id, "r0m1", "p2", 1);
    assert.equal(tournamentRounds(semi2)[1][0].players[1]?.name, "C");
    const [final] = confirmTournamentWinner("one", epoch, start.id, "r1m0", "p2", 2);
    assert.equal(tournamentRounds(final)[1][0].winner?.name, "C");
    const [undone] = undoTournamentWinner("one", epoch, start.id, 3);
    assert.equal(tournamentRounds(undone)[1][0].winner, null);
    assert.equal(tournamentRounds(undone)[0][1].winner?.name, "C");
    assert.throws(() => createPrivateTournament("one", epoch, "Duplikat", ["A", "a", "C", "D"]));
    const [eight] = createPrivateTournament("one", epoch, "Achter", [
      "A",
      "B",
      "C",
      "D",
      "E",
      "F",
      "G",
      "H",
    ]);
    assert.deepEqual(
      tournamentRounds(eight).map((r) => r.length),
      [4, 2, 1],
    );
    setAloOwner("two");
    assert.equal(readPrivateTournaments("two", getAloOwnerEpoch()).length, 0);
    assert.throws(() => undoTournamentWinner("one", epoch, start.id, 2));
    setAloOwner("one");
    assert.equal(readPrivateTournaments("one", getAloOwnerEpoch()).length, 2);
    assert.throws(() => removePrivateTournament("one", epoch, start.id));
    assert.equal(removePrivateTournament("one", getAloOwnerEpoch(), start.id).length, 1);
  } finally {
    setAloOwner(null);
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
import { canConfirmBattleInvite } from "../src/lib/battle-invite-preview.ts";
test("challenge invitation rejected after changed settings, friendship removal or pending duplicate", () => {
  const settings = { id: "friend", mode: "timed", durationS: 60, targetReps: 0 };
  const preview = { ...settings, name: "Friend" };
  assert.equal(canConfirmBattleInvite(preview, settings, [{ id: "friend" }], []), true);
  assert.equal(
    canConfirmBattleInvite(preview, { ...settings, durationS: 90 }, [{ id: "friend" }], []),
    false,
  );
  assert.equal(canConfirmBattleInvite(preview, settings, [], []), false);
  assert.equal(
    canConfirmBattleInvite(
      preview,
      settings,
      [{ id: "friend" }],
      [{ recipientId: "friend", status: "pending" }],
    ),
    false,
  );
  assert.equal(canConfirmBattleInvite(null, settings, [{ id: "friend" }], []), false);
});
