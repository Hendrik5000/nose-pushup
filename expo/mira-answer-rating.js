// Device-local metadata. Keep the actual message object stable for copy/reader receipts.
export function createMiraAnswerRatings() {
  const values = new WeakMap();
  const valid = (message) =>
    message?.role === "assistant" &&
    typeof message.content === "string" &&
    !!message.content.trim();
  function get(message) {
    if (!valid(message)) return null;
    const value = values.has(message) ? values.get(message) : message.answerRating;
    return value === "up" || value === "down" ? value : null;
  }
  function toggle({
    message,
    direction,
    account,
    owner,
    epoch,
    current,
    history,
    persist,
    temporary,
  }) {
    if (
      !valid(message) ||
      !["up", "down"].includes(direction) ||
      !account?.current() ||
      account.owner !== owner ||
      account.epoch !== epoch ||
      !current() ||
      !history.includes(message) ||
      (!temporary && typeof persist !== "function")
    )
      return false;
    values.set(message, get(message) === direction ? null : direction);
    if (!temporary) persist();
    return true;
  }
  function serialize(sessions) {
    return JSON.stringify(
      sessions.map((session) => ({
        ...session,
        messages: Array.isArray(session.messages)
          ? session.messages.map((message) => {
              if (!message || typeof message !== "object") return message;
              const { answerRating, ...rest } = message;
              const rating = get(message);
              return rating ? { ...rest, answerRating: rating } : rest;
            })
          : session.messages,
      })),
    );
  }
  return { get, toggle, serialize };
}
