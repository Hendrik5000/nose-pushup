// Device-only, explicit warm-session import. Never opens URLs or sends data to Mira.
export function validIncomingText(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 2000 &&
    !!value.trim() &&
    !/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value)
  );
}
const validToken = (value) =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function incomingShareCurrent(record, account) {
  return (
    !!record &&
    Number.isSafeInteger(record.id) &&
    record.id > 0 &&
    validIncomingText(record.text) &&
    !!account &&
    typeof account.current === "function" &&
    record.owner === account.owner &&
    record.epoch === account.epoch &&
    account.current()
  );
}
export function createIncomingShareReceiver(bridge, tokenFactory, deliver, initialActive = true) {
  let session = null,
    pending = null,
    sequence = 0,
    closed = false,
    active = initialActive,
    foregroundEpoch = 0;
  let queue = Promise.resolve();
  const supported = ["armShare", "disarmShare", "takeShare"].every(
    (k) => typeof bridge?.[k] === "function",
  );
  const current = (issued) => !closed && !!issued && session === issued && issued.lease.current();
  const enqueue = (job) => {
    queue = queue
      .catch(() => {})
      .then(job)
      .catch(() => {});
    return queue;
  };
  function clear() {
    if (pending) {
      pending = null;
      deliver(null);
    }
  }
  async function poll(issued, turn = foregroundEpoch) {
    if (
      !supported ||
      !active ||
      turn !== foregroundEpoch ||
      pending ||
      !current(issued) ||
      !issued.armed
    )
      return;
    const value = await bridge.takeShare(issued.token);
    if (
      !active ||
      turn !== foregroundEpoch ||
      pending ||
      !current(issued) ||
      !validIncomingText(value)
    )
      return;
    pending = Object.freeze({
      id: ++sequence,
      owner: issued.lease.owner,
      epoch: issued.lease.epoch,
      text: value,
    });
    deliver(pending);
  }
  return {
    account(lease) {
      if (closed || !supported) return;
      const next = lease?.current() ? lease : null;
      if (
        session &&
        next &&
        session.lease.owner === next.owner &&
        session.lease.epoch === next.epoch &&
        session.lease.current()
      ) {
        const issued = session;
        return enqueue(() => poll(issued));
      }
      const previous = session;
      clear();
      const token = next ? tokenFactory() : null;
      const issued = next && validToken(token) ? { lease: next, token, armed: false } : null;
      session = issued;
      return enqueue(async () => {
        if (previous) await bridge.disarmShare(previous.token);
        if (!current(issued)) return;
        const armed = await bridge.armShare(issued.token);
        if (!current(issued)) {
          await bridge.disarmShare(issued.token);
          return;
        }
        issued.armed = armed === true;
        await poll(issued);
      });
    },
    foreground() {
      if (closed) return;
      if (!active) foregroundEpoch++;
      active = true;
      const issued = session,
        turn = foregroundEpoch;
      return enqueue(() => poll(issued, turn));
    },
    background() {
      active = false;
      foregroundEpoch++;
      clear();
    },
    isCurrent(record) {
      return (
        !!record &&
        pending === record &&
        active &&
        current(session) &&
        incomingShareCurrent(record, session.lease)
      );
    },
    dismiss(record) {
      if (!this.isCurrent(record)) return false;
      clear();
      return true;
    },
    close() {
      const previous = session;
      closed = true;
      active = false;
      session = null;
      clear();
      if (supported && previous) return enqueue(() => bridge.disarmShare(previous.token));
    },
  };
}
