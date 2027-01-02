import { games } from "./games.js";
export const defaultOptions = Object.freeze({ showHints: true, reduceMenuMotion: false });
function valid(value) {
  return (
    value &&
    Object.keys(value).length === 2 &&
    typeof value.showHints === "boolean" &&
    typeof value.reduceMenuMotion === "boolean"
  );
}
// A quick return from a detail screen must wait for that game's pending writes.
export function gameOptionsStore(vault) {
  const pending = new Map();
  function enqueue(uid, game, operation) {
    if (
      typeof uid !== "string" ||
      !/^[-a-zA-Z0-9_]+$/.test(uid) ||
      !games.some((entry) => entry.game === game)
    )
      return Promise.reject(Error("Ungültiges Spiel oder Konto"));
    const key = "games.options." + uid + "." + game;
    const task = (pending.get(key) ?? Promise.resolve()).then(() => operation(key));
    const clear = () => {
      if (pending.get(key) === tail) pending.delete(key);
    };
    const tail = task.then(clear, clear);
    pending.set(key, tail);
    return task;
  }
  return {
    read: (uid, game) =>
      enqueue(uid, game, async (key) => {
        const raw = await vault.getItemAsync(key);
        if (raw == null) return defaultOptions;
        const result = JSON.parse(raw);
        if (!valid(result)) throw Error("Ungültige Einstellungen");
        return result;
      }),
    write: (uid, game, next) =>
      enqueue(uid, game, (key) => {
        if (!valid(next)) throw Error("Ungültige Einstellungen");
        return vault.setItemAsync(key, JSON.stringify(next));
      }),
  };
}
