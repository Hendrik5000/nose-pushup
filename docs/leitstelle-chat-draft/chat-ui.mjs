const $ = (id) => document.getElementById(id);
const history = $("history"),
  status = $("status"),
  text = $("text"),
  send = $("send");
const messages = new Map();
let cursor = null,
  replyTo = null,
  pending = null,
  loaded = false,
  refreshing = false,
  sending = false;
function element(tag, value, className) {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function setReply(message) {
  if (sending || pending) return;
  replyTo = message?.id ?? null;
  $("reply").hidden = !message;
  $("reply-label").textContent = message
    ? "Antwort an " + message.sender + ": " + message.text.slice(0, 110)
    : "";
  if (message) text.focus();
}
function createRow(message) {
  const row = element("article");
  row.dataset.messageId = String(message.id);
  const meta = element("div", undefined, "meta");
  meta.append(
    element("strong", message.sender),
    element("span", message.senderType === "code" ? "Code-Agent" : "Alo-Konto"),
    element(
      "time",
      new Date(message.created).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }),
    ),
  );
  row.append(meta);
  if (message.replyTo !== null) {
    const original = messages.get(message.replyTo);
    const quote = element(
      "div",
      original
        ? original.sender + ": " + original.text.slice(0, 120)
        : "Antwort auf #" + message.replyTo,
      "quote",
    );
    row.append(quote);
  }
  row.append(element("div", message.text, "bubble"));
  const button = element("button", "Antworten", "reply-button");
  button.type = "button";
  button.ariaLabel = "Auf Nachricht " + message.id + " von " + message.sender + " antworten";
  button.onclick = () => setReply(message);
  row.append(button);
  return row;
}
function render(batch, own = false) {
  const near = history.scrollHeight - history.scrollTop - history.clientHeight < 140;
  for (const message of batch) {
    if (messages.has(message.id)) continue;
    messages.set(message.id, message);
    const next = Array.from(history.children).find(
      (row) => Number(row.dataset.messageId) > message.id,
    );
    history.insertBefore(createRow(message), next ?? null);
  }
  if (near || own) history.scrollTop = history.scrollHeight;
}
function lock() {
  text.disabled = !loaded || sending || !!pending;
  send.disabled = !loaded || sending;
}
function loseAccess() {
  loaded = false;
  cursor = null;
  pending = null;
  replyTo = null;
  messages.clear();
  history.replaceChildren();
  text.value = "";
  $("reply").hidden = true;
  lock();
}
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    let more;
    do {
      const response = await fetch(
        "/api/leitstelle/chat" + (cursor === null ? "" : "?after=" + cursor),
        { cache: "no-store" },
      );
      if (response.status === 403) {
        loseAccess();
        throw Error("Kein Chat-Zugriff");
      }
      if (!response.ok) throw Error("Chat nicht erreichbar");
      const data = await response.json();
      render(data.messages);
      cursor = data.cursor;
      more = data.hasMore;
    } while (more);
    loaded = true;
    lock();
    status.textContent = pending
      ? "Versand nicht bestätigt. Tippe erneut auf Senden."
      : "Verbunden · privater Raum";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    refreshing = false;
  }
}
$("refresh").onclick = refresh;
$("cancel-reply").onclick = () => setReply(null);
$("composer").onsubmit = async (event) => {
  event.preventDefault();
  if (!loaded || sending || (!pending && !text.value.trim())) return;
  pending ??= { clientId: crypto.randomUUID(), text: text.value.trim(), replyTo };
  sending = true;
  lock();
  status.textContent = "Nachricht wird gesendet …";
  try {
    const response = await fetch("/api/leitstelle/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pending),
    });
    if (response.status === 403) {
      loseAccess();
      throw Error("Kein Chat-Zugriff");
    }
    if (!response.ok) {
      // Unambiguous validation rejection can be corrected; network/unknown retains same ID.
      if (response.status === 400 || response.status === 413 || response.status === 409) {
        pending = null;
        throw Error("Nachricht abgelehnt. Bitte überarbeiten.");
      }
      throw Error("Versand nicht bestätigt. Tippe erneut auf Senden.");
    }
    const result = await response.json();
    // Refresh from the previous cursor so other intervening messages cannot be skipped.
    render([result.message], true);
    pending = null;
    text.value = "";
    sending = false;
    setReply(null);
    await refresh();
    history.scrollTop = history.scrollHeight;
    status.textContent = "Nachricht bestätigt";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    sending = false;
    lock();
  }
};
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 3500);
