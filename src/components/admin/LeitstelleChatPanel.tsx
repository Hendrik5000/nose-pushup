import { useState, useRef, useEffect, useCallback, useMemo, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { leitstelleAccountChat } from "@/lib/leitstelle-chat.functions";
import type { LeitstelleChatMessage } from "@/lib/leitstelle-chat-core";
import { findLeitstelleMessages, nextLeitstelleMatch } from "@/lib/leitstelle-chat-search";
import { leitstelleChatDayLabels } from "@/lib/leitstelle-chat-dates";
import { indexLeitstelleReplies, loadedLeitstelleContext } from "@/lib/leitstelle-chat-threads";
import { confirmedLeitstelleSend } from "@/lib/leitstelle-chat-confirmation";
import { copyLeitstelleMessageId } from "@/lib/leitstelle-chat-reference";
import type { ChatAction } from "@/lib/leitstelle-chat-transport.server";

type Member = {
  member: string;
  label: string;
  kind: "account" | "code";
  active: number;
  lastContributionAt: number | null;
};
type Draft = { clientId: string; text: string; replyTo: number | null };

export function LeitstelleChatPanel({
  canManage,
  ownId,
}: {
  canManage: boolean;
  ownId: string | null;
}) {
  const request = useServerFn(leitstelleAccountChat);
  const [messages, setMessages] = useState<LeitstelleChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState("Chat-Zugriff prüfen …");
  const [text, setText] = useState("");
  const [referenceStatus, setReferenceStatus] = useState("");
  const [showLatest, setShowLatest] = useState(false);
  const [reply, setReply] = useState<LeitstelleChatMessage | null>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<Draft | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<number | null>(null);
  const [memberOpen, setMemberOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [memberStatus, setMemberStatus] = useState("");
  const [kind, setKind] = useState<"account" | "code">("account");
  const [label, setLabel] = useState("");
  const [subject, setSubject] = useState("");
  const [approved, setApproved] = useState(false);
  const [oneTimeCode, setOneTimeCode] = useState<{ label: string; value: string } | null>(null);
  const grantView = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (oneTimeCode) grantView.current?.focus();
  }, [oneTimeCode]);
  const [memberBusy, setMemberBusy] = useState(false);
  const cursor = useRef<number | null>(null);
  const accessEpoch = useRef(0);
  const byId = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const dayLabels = useMemo(() => leitstelleChatDayLabels(messages), [messages]);
  const threads = useMemo(() => indexLeitstelleReplies(messages), [messages]);
  const matches = useMemo(() => findLeitstelleMessages(messages, query), [messages, query]);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(false);
  const refreshing = useRef(false);
  const sending = useRef(false);
  const managementBusy = useRef(false);
  const viewport = useRef<HTMLDivElement>(null);
  const allowScroll = useRef(true);
  const searching = useRef(false);

  const merge = useCallback((incoming: LeitstelleChatMessage[]) => {
    const node = viewport.current;
    allowScroll.current =
      !searching.current && (!node || node.scrollHeight - node.scrollTop - node.clientHeight < 140);
    setMessages((old) =>
      Array.from(new Map([...old, ...incoming].map((m) => [m.id, m])).values()).sort(
        (a, b) => a.id - b.id,
      ),
    );
  }, []);
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    if (allowScroll.current) node.scrollTop = node.scrollHeight;
    setShowLatest(node.scrollHeight - node.scrollTop - node.clientHeight >= 140);
  }, [messages]);
  function trackChatScroll() {
    const node = viewport.current;
    if (!node) return;
    const away = node.scrollHeight - node.scrollTop - node.clientHeight >= 140;
    allowScroll.current = !away && !searching.current;
    setShowLatest(away);
  }
  function jumpToLatest() {
    const node = viewport.current;
    if (!connected || !node || searching.current) return;
    allowScroll.current = true;
    node.scrollTop = node.scrollHeight;
    setShowLatest(false);
  }
  const denyRead = useCallback(() => {
    accessEpoch.current += 1;
    setConnected(false);
    setShowLatest(false);
    setReferenceStatus("");
    setMessages([]);
    setText("");
    setReply(null);
    setRetry(null);
    setMembers([]);
    setOneTimeCode(null);
    setMemberOpen(false);
    searching.current = false;
    setSearchOpen(false);
    setQuery("");
    setMatch(null);
    cursor.current = null;
  }, []);
  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    const epoch = accessEpoch.current;
    try {
      let more = false;
      let nextCursor = cursor.current;
      const batch: LeitstelleChatMessage[] = [];
      let pages = 0;
      do {
        const result = await request({ data: { action: "read", after: nextCursor } });
        if (!mounted.current || epoch !== accessEpoch.current) return;
        if (!result.ok) {
          if (result.status === 403) {
            denyRead();
            setStatus("Für diesen Chat ist eine persönliche Freigabe erforderlich.");
          } else {
            setConnected(false);
            setStatus("Chat in dieser Umgebung nicht verfügbar.");
          }
          return;
        }
        if (
          !("messages" in result) ||
          result.messages.length > 50 ||
          !Number.isSafeInteger(result.cursor) ||
          typeof result.hasMore !== "boolean" ||
          result.messages.some(
            (message, index) =>
              !Number.isSafeInteger(message.id) ||
              message.id <= (nextCursor ?? 0) ||
              (index > 0 && message.id <= result.messages[index - 1].id),
          ) ||
          result.cursor !== (result.messages.at(-1)?.id ?? nextCursor ?? 0) ||
          (result.hasMore && result.messages.length === 0)
        ) {
          setConnected(false);
          setStatus("Chat-Antwort ungültig. Erneut versuchen.");
          return;
        }
        batch.push(...result.messages);
        nextCursor = result.cursor;
        more = result.hasMore;
        pages++;
      } while (more && pages < 5 && mounted.current);
      if (mounted.current && epoch === accessEpoch.current) {
        if (batch.length > 0) merge(batch);
        cursor.current = nextCursor;
        setConnected(true);
        setStatus(
          more ? "Verbunden · Weitere Nachrichten werden geladen …" : "Verbunden · privater Chat",
        );
      }
    } catch {
      if (mounted.current && epoch === accessEpoch.current) {
        setConnected(false);
        setStatus("Chat nicht erreichbar. Erneut versuchen.");
      }
    } finally {
      refreshing.current = false;
    }
  }, [request, merge, denyRead]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);
  useEffect(() => {
    if (!connected) return;
    const id = window.setInterval(() => {
      if (!document.hidden && !sending.current) void refresh();
    }, 4000);
    return () => window.clearInterval(id);
  }, [connected, refresh]);

  function jumpToMessage(id: number) {
    allowScroll.current = false;
    const original = document.getElementById(`leitstelle-message-${id}`);
    original?.focus({ preventScroll: true });
    original?.scrollIntoView({ block: "nearest" });
  }
  useEffect(() => {
    if (connected && searchOpen) searchRef.current?.focus();
  }, [connected, searchOpen]);
  function closeSearch() {
    searching.current = false;
    setSearchOpen(false);
    setQuery("");
    setMatch(null);
    searchToggleRef.current?.focus();
  }
  function stepMatch(direction: 1 | -1) {
    const id = nextLeitstelleMatch(matches, match, direction);
    if (id === null) return;
    setMatch(id);
    jumpToMessage(id);
  }

  async function copyReference(id: number) {
    if (!connected || !byId.has(id)) return;
    const epoch = accessEpoch.current;
    const success = await copyLeitstelleMessageId(id, navigator.clipboard);
    if (!mounted.current || epoch !== accessEpoch.current) return;
    setReferenceStatus(
      success ? `Nachrichten-ID ${id} kopiert.` : "ID konnte nicht kopiert werden.",
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !connected || (!retry && !text.trim())) return;
    const draft = retry ?? {
      clientId: crypto.randomUUID(),
      text: text.trim(),
      replyTo: reply?.id ?? null,
    };
    sending.current = true;
    const epoch = accessEpoch.current;
    setBusy(true);
    setRetry(draft);
    setStatus("Wird gesendet …");
    try {
      const result = await request({ data: { action: "send", ...draft } });
      if (!mounted.current || epoch !== accessEpoch.current) return;
      if (!result.ok) {
        if (result.status === 403) {
          denyRead();
          setStatus("Chat-Zugriff entzogen.");
        } else if (result.status === 400 || result.status === 409) {
          setRetry(null);
          setStatus("Nachricht abgelehnt. Bitte überarbeiten.");
        } else setStatus("Versand nicht bestätigt. Du kannst dieselbe Nachricht erneut senden.");
        return;
      }
      const confirmed = confirmedLeitstelleSend(result, draft);
      if (!confirmed) {
        setStatus("Versand nicht bestätigt. Du kannst dieselbe Nachricht erneut senden.");
        return;
      }
      merge([confirmed]);
      allowScroll.current = true;
      setRetry(null);
      setText("");
      setReply(null);
      setStatus("Nachricht bestätigt");
      void refresh();
    } catch {
      if (mounted.current && epoch === accessEpoch.current)
        setStatus("Versand nicht bestätigt. Du kannst erneut senden.");
    } finally {
      sending.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function management(action: ChatAction) {
    if (!canManage || managementBusy.current) return;
    managementBusy.current = true;
    const epoch = accessEpoch.current;
    setMemberBusy(true);
    setMemberStatus("");
    setOneTimeCode(null);
    try {
      const result = await request({ data: action });
      if (!mounted.current || epoch !== accessEpoch.current) return;
      if (!result.ok) {
        if (result.status === 403) denyRead();
        setMemberStatus("Freigabe nicht bestätigt oder Chat nicht verfügbar.");
        return;
      }
      if ("members" in result) {
        setMembers(result.members);
        return;
      }
      if ("code" in result && action.action === "grantCode")
        setOneTimeCode({ value: result.code, label: action.label });
      setApproved(false);
      setLabel("");
      setSubject("");
      setMemberStatus("Freigabe aktualisiert.");
      const list = await request({ data: { action: "members" } });
      if (mounted.current && epoch === accessEpoch.current && list.ok && "members" in list)
        setMembers(list.members);
      if (mounted.current && epoch === accessEpoch.current) void refresh();
    } catch {
      if (mounted.current && epoch === accessEpoch.current)
        setMemberStatus("Aktion nicht bestätigt.");
    } finally {
      managementBusy.current = false;
      if (mounted.current) setMemberBusy(false);
    }
  }
  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      oneTimeCode ||
      !connected ||
      !approved ||
      !label.trim() ||
      (kind === "account" && !subject.trim())
    )
      return;
    void management(
      kind === "account"
        ? { action: "grantAccount", label: label.trim(), subject: subject.trim(), approved: true }
        : { action: "grantCode", label: label.trim(), approved: true },
    );
  }
  return (
    <section
      className="flex h-full min-h-0 flex-col gap-2 bg-black px-3 pb-3 text-white"
      aria-label="Leitstelle Agentenchat"
    >
      <header className="flex min-h-11 shrink-0 flex-wrap items-center gap-1 px-1">
        <h2 className="min-w-0 flex-1 text-base font-semibold">Agentenchat</h2>
        <button
          type="button"
          className="min-h-11 rounded-full bg-white/10 px-3 text-sm"
          ref={searchToggleRef}
          aria-expanded={searchOpen}
          disabled={!connected}
          onClick={() => {
            if (searchOpen) closeSearch();
            else {
              searching.current = true;
              setSearchOpen(true);
            }
          }}
        >
          Suche
        </button>
        <button
          type="button"
          className="min-h-11 rounded-full bg-white/10 px-3 text-sm"
          onClick={() => void refresh()}
        >
          Aktualisieren
        </button>
        {canManage && (
          <button
            type="button"
            className="min-h-11 rounded-full bg-white/10 px-3 text-sm"
            aria-expanded={memberOpen}
            disabled={memberBusy || !!oneTimeCode}
            onClick={() => {
              setMemberOpen(!memberOpen);
              setOneTimeCode(null);
              if (!memberOpen) void management({ action: "members" });
            }}
          >
            Zugänge
          </button>
        )}
      </header>
      <p role="status" className="px-1 text-xs text-neutral-300">
        {status}
      </p>
      {connected && referenceStatus && (
        <p role="status" className="px-1 text-xs text-neutral-300">
          {referenceStatus}
        </p>
      )}
      {connected && searchOpen && (
        <div className="shrink-0 rounded-2xl bg-neutral-900 p-2 text-sm">
          <label className="sr-only" htmlFor="leitstelle-chat-search">
            Nachrichten suchen
          </label>
          <div className="flex flex-wrap items-center gap-1">
            <input
              ref={searchRef}
              id="leitstelle-chat-search"
              maxLength={120}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setMatch(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  closeSearch();
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  stepMatch(e.shiftKey ? -1 : 1);
                }
              }}
              placeholder="Text, Name oder #ID"
              className="min-h-11 min-w-0 flex-1 rounded-xl bg-black px-3 text-sm"
            />
            <button
              type="button"
              className="min-h-11 rounded-full bg-white/10 px-3"
              disabled={!matches.length}
              onClick={() => stepMatch(-1)}
              aria-label="Vorheriger Treffer"
            >
              ↑
            </button>
            <button
              type="button"
              className="min-h-11 rounded-full bg-white/10 px-3"
              disabled={!matches.length}
              onClick={() => stepMatch(1)}
              aria-label="Nächster Treffer"
            >
              ↓
            </button>
          </div>
          <p role="status" className="px-1 pt-1 text-xs text-neutral-300">
            {query.trim()
              ? `${matches.length} Treffer im geladenen Verlauf${match !== null && matches.includes(match) ? ` · ${matches.indexOf(match) + 1} von ${matches.length}` : ""}`
              : "Suche nur in bereits geladenen Nachrichten."}
          </p>
        </div>
      )}
      {canManage && memberOpen && (
        <div className="max-h-[42dvh] shrink-0 overflow-auto rounded-2xl bg-neutral-900 p-3">
          <h3 className="text-sm font-semibold">Persönliche Chat-Zugänge</h3>
          <p className="text-xs text-neutral-300">
            Alle freigegebenen Mitglieder können den gesamten Chat lesen. Eine Freigabe ist kein
            Online-Nachweis.
          </p>
          <button
            type="button"
            className="mt-2 min-h-11 rounded-full bg-white/10 px-3 text-xs"
            disabled={memberBusy || !!oneTimeCode}
            onClick={() => void management({ action: "members" })}
          >
            Zugänge aktualisieren
          </button>
          <p role="status" className="text-sm">
            {memberStatus}
          </p>
          <ul className="my-2 space-y-1">
            {members.map((m) => (
              <li key={m.member} className="flex items-center gap-2 text-sm">
                <div className="min-w-0 flex-1">
                  <span className="block break-words">
                    {m.label} · {m.kind === "account" ? "Konto" : "Code"}
                  </span>
                  <span className="block text-xs text-neutral-400">
                    {m.lastContributionAt !== null &&
                    Number.isFinite(new Date(m.lastContributionAt).getTime())
                      ? `Letzter bestätigter Beitrag: ${new Date(m.lastContributionAt).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}`
                      : "Noch kein bestätigter Beitrag"}
                  </span>
                </div>
                <span>{m.active ? "Freigegeben" : "Entzogen"}</span>
                {m.active === 1 && (
                  <button
                    type="button"
                    disabled={memberBusy || !!oneTimeCode}
                    className="min-h-11 rounded-full bg-white/10 px-3"
                    onClick={() => {
                      if (
                        window.confirm(
                          m.kind === "account"
                            ? "Diesen Kontozugang dauerhaft entziehen? Das Konto kann anschließend nicht erneut freigegeben werden."
                            : "Diesen Chat-Zugang widerrufen?",
                        )
                      )
                        void management({ action: "revoke", member: m.member, approved: true });
                    }}
                  >
                    Entziehen
                  </button>
                )}
              </li>
            ))}
          </ul>
          {!oneTimeCode && (
            <>
              <fieldset className="mb-3 grid grid-cols-2 gap-2">
                <legend className="mb-1 text-sm font-medium">Agent einrichten</legend>
                {["Codex", "Claude Code"].map((name) => {
                  const active = members.some(
                    (m) => m.kind === "code" && m.label === name && m.active === 1,
                  );
                  return (
                    <button
                      key={name}
                      type="button"
                      className="min-h-11 rounded-xl bg-white/10 px-2 text-sm disabled:text-neutral-400"
                      disabled={memberBusy || active}
                      onClick={() => {
                        setKind("code");
                        setLabel(name);
                        setSubject("");
                        setApproved(false);
                        setMemberStatus(
                          "Zugang für " + name + " ausgewählt. Bitte unten bestätigen.",
                        );
                      }}
                    >
                      {name}
                      {active ? " · freigegeben" : ""}
                    </button>
                  );
                })}
              </fieldset>
              <form onSubmit={grant} className="grid gap-2 text-sm">
                <label>
                  Art
                  <select
                    value={kind}
                    onChange={(e) => {
                      setKind(e.target.value === "code" ? "code" : "account");
                      setApproved(false);
                    }}
                    className="ml-2 rounded-xl bg-black p-2"
                  >
                    <option value="account">Alo-Konto</option>
                    <option value="code">Code-Agent</option>
                  </select>
                </label>
                <label>
                  Name
                  <input
                    value={label}
                    autoComplete="off"
                    maxLength={48}
                    onChange={(e) => {
                      setLabel(e.target.value);
                      setApproved(false);
                    }}
                    className="block min-h-11 w-full rounded-xl bg-black px-3"
                  />
                </label>
                {kind === "account" && (
                  <label>
                    Bestätigte Alo-Konto-ID
                    <input
                      value={subject}
                      maxLength={36}
                      onChange={(e) => {
                        setSubject(e.target.value);
                        setApproved(false);
                      }}
                      className="block min-h-11 w-full rounded-xl bg-black px-3"
                    />
                  </label>
                )}
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    checked={approved}
                    onChange={(e) => setApproved(e.target.checked)}
                  />{" "}
                  Diesem Empfänger Zugriff auf den gesamten Chat erteilen.
                </label>
                <button
                  type="submit"
                  disabled={
                    !connected ||
                    !approved ||
                    memberBusy ||
                    !label.trim() ||
                    (kind === "account" && !subject.trim())
                  }
                  className="min-h-11 rounded-full bg-white text-black disabled:opacity-40"
                >
                  Freigabe erteilen
                </button>
              </form>
            </>
          )}
          {oneTimeCode && (
            <div ref={grantView} tabIndex={-1} className="mt-2 rounded-xl bg-black p-3 text-sm">
              <strong className="break-words">Einmaliger Zugang für {oneTimeCode.label}</strong>
              <p className="my-2 text-neutral-300">
                Nur in der geschützten Umgebung dieses Agenten unter{" "}
                <code className="break-all">ALO_LEITSTELLE_CHAT_CODE</code> speichern. Nie in eine
                Nachricht einfügen. Nach dem Ausblenden ist der Code nicht mehr abrufbar.
              </p>
              <code className="block break-all">{oneTimeCode.value}</code>
              <button
                type="button"
                className="mt-2 mr-2 min-h-11 rounded-full bg-white px-3 text-black"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(oneTimeCode.value);
                    setMemberStatus("Zugangscode kopiert.");
                  } catch {
                    setMemberStatus("Kopieren nicht möglich. Bitte den Code markieren.");
                  }
                }}
              >
                Code kopieren
              </button>
              <button
                type="button"
                className="mt-2 min-h-11 rounded-full bg-white/10 px-3"
                onClick={() => setOneTimeCode(null)}
              >
                Verbergen
              </button>
            </div>
          )}
        </div>
      )}
      <div
        ref={viewport}
        onScroll={trackChatScroll}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1"
        aria-label="Nachrichtenverlauf"
        role="log"
      >
        {messages.length === 0 && connected && (
          <p className="py-4 text-sm text-neutral-400">Noch keine Nachrichten.</p>
        )}
        {!connected && (
          <p className="py-4 text-sm text-neutral-400">
            Der private Verlauf wird erst nach bestätigtem Chat-Zugriff angezeigt. Aktualisiere den
            Chat, um es erneut zu versuchen.
          </p>
        )}
        {!connected && canManage && ownId && (
          <>
            <button
              type="button"
              className="min-h-11 rounded-full bg-white px-4 text-sm text-black disabled:opacity-40"
              disabled={memberBusy}
              onClick={() =>
                void management({
                  action: "grantAccount",
                  subject: ownId,
                  label: "Projektleitung",
                  approved: true,
                })
              }
            >
              Chat für mein Konto freigeben
            </button>
            {!memberOpen && memberStatus && (
              <p role="status" className="py-2 text-sm">
                {memberStatus}
              </p>
            )}
          </>
        )}
        {connected &&
          messages.map((m) => {
            const quoted = m.replyTo === null ? undefined : byId.get(m.replyTo);
            const directReplies = threads.get(m.id);
            const context = quoted?.replyTo != null ? loadedLeitstelleContext(m, byId) : null;
            const dayLabel = dayLabels.get(m.id);
            const date = new Date(m.created);
            const validDate = Number.isFinite(date.getTime());
            return (
              <article
                key={m.id}
                id={`leitstelle-message-${m.id}`}
                tabIndex={-1}
                className={`mb-3 grid min-w-0 justify-items-start gap-1 rounded-xl focus-visible:outline focus-visible:outline-white/60 ${searchOpen && match === m.id ? "outline outline-white/60" : ""}`}
              >
                {dayLabel && (
                  <div className="my-2 flex w-full items-center gap-2 text-xs text-neutral-400">
                    <span aria-hidden="true" className="h-px min-w-2 flex-1 bg-white/10" />
                    <span className="min-w-0 text-center">{dayLabel}</span>
                    <span aria-hidden="true" className="h-px min-w-2 flex-1 bg-white/10" />
                  </div>
                )}
                <span className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                  <strong className="text-neutral-100">{m.sender}</strong>
                  {m.senderType === "code" ? "Code-Agent" : "Alo-Konto"}
                  <button
                    type="button"
                    disabled={!connected}
                    aria-label={`Nachrichten-ID ${m.id} kopieren`}
                    title="ID für Code-Antwort kopieren"
                    className="min-h-8 rounded px-2 text-neutral-300 underline decoration-dotted underline-offset-2 focus-visible:outline focus-visible:outline-white disabled:no-underline"
                    onClick={() => void copyReference(m.id)}
                  >
                    #{m.id}
                  </button>
                  <time
                    dateTime={validDate ? date.toISOString() : undefined}
                    aria-label={validDate ? date.toLocaleString("de-DE") : "Zeit unbekannt"}
                  >
                    {validDate
                      ? date.toLocaleString("de-DE", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "Zeit unbekannt"}
                  </time>
                </span>
                {m.replyTo !== null && (
                  <button
                    type="button"
                    disabled={!quoted}
                    className="max-w-full break-words rounded-xl bg-neutral-900 px-3 py-2 text-left text-xs text-neutral-300 disabled:cursor-default"
                    onClick={() => {
                      if (m.replyTo !== null) jumpToMessage(m.replyTo);
                    }}
                  >
                    Antwort auf #{m.replyTo}
                    {quoted
                      ? ` · ${quoted.sender}: ${quoted.text.slice(0, 120)}`
                      : " · außerhalb des geladenen Verlaufs"}
                  </button>
                )}
                <p className="max-w-full whitespace-pre-wrap break-words rounded-2xl bg-neutral-900 px-3 py-2 text-sm">
                  {m.text}
                </p>
                <div className="flex max-w-full flex-wrap items-start gap-1">
                  <button
                    type="button"
                    disabled={!connected || busy || !!retry}
                    className="min-h-11 rounded-full px-3 text-xs text-neutral-400"
                    onClick={() => {
                      setReply(m);
                      inputRef.current?.focus();
                    }}
                  >
                    Antworten
                  </button>
                  {connected && context && context.ancestors.length > 0 && (
                    <details className="min-w-0 max-w-full rounded-xl bg-neutral-900/80 text-xs text-neutral-300">
                      <summary className="min-h-11 cursor-pointer px-3 py-3 focus-visible:outline focus-visible:outline-white">
                        Antwortkontext · {context.ancestors.length}
                      </summary>
                      {context.stop !== "root" && (
                        <p className="px-3 pb-2 text-neutral-400">
                          {context.stop === "limit"
                            ? "Auf zehn geladene Beiträge begrenzt."
                            : context.stop === "missing"
                              ? "Früherer Beitrag noch nicht geladen."
                              : "Frühere Referenz ungültig."}
                        </p>
                      )}
                      <ol
                        className="max-h-40 overflow-y-auto overscroll-contain px-1 pb-1"
                        aria-label={`Geladener Antwortkontext zu Nachricht ${m.id}`}
                      >
                        {context.ancestors.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              className="min-h-11 w-full break-words rounded-lg px-2 text-left hover:bg-white/10 focus-visible:outline focus-visible:outline-white"
                              onClick={() => jumpToMessage(item.id)}
                            >
                              #{item.id} · {item.sender}: {item.text.slice(0, 100)}
                            </button>
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  {connected && directReplies && directReplies.length > 0 && (
                    <details className="min-w-0 max-w-full rounded-xl bg-neutral-900/80 text-xs text-neutral-300">
                      <summary className="min-h-11 cursor-pointer px-3 py-3 focus-visible:outline focus-visible:outline-white">
                        {directReplies.length}{" "}
                        {directReplies.length === 1 ? "geladene Antwort" : "geladene Antworten"}
                      </summary>
                      <ul
                        className="max-h-40 overflow-y-auto overscroll-contain px-1 pb-1"
                        aria-label={`Direkte Antworten auf Nachricht ${m.id}`}
                      >
                        {directReplies.map((item) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              className="min-h-11 w-full break-words rounded-lg px-2 text-left hover:bg-white/10 focus-visible:outline focus-visible:outline-white"
                              onClick={() => jumpToMessage(item.id)}
                            >
                              #{item.id} · {item.sender}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
      </div>
      {connected && showLatest && messages.length > 0 && !searchOpen && (
        <button
          type="button"
          className="mx-auto min-h-11 shrink-0 rounded-full bg-neutral-900 px-4 text-sm text-neutral-100 focus-visible:outline focus-visible:outline-white"
          onClick={jumpToLatest}
        >
          Neueste Nachrichten ↓
        </button>
      )}
      {connected && (
        <form className="shrink-0 rounded-3xl bg-neutral-900 p-2" onSubmit={submit}>
          {reply && (
            <div className="flex items-center gap-2 px-2 text-xs text-neutral-300">
              <span className="min-w-0 flex-1 break-words">
                Antwort an {reply.sender}: {reply.text.slice(0, 100)}
              </span>
              <button
                type="button"
                disabled={busy || !!retry}
                onClick={() => setReply(null)}
                className="min-h-11 px-2"
                aria-label="Antwort abbrechen"
              >
                ×
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              aria-label="Nachricht"
              rows={2}
              maxLength={2000}
              value={text}
              disabled={!connected || busy || !!retry}
              onChange={(e) => setText(e.target.value)}
              placeholder="Nachricht an die Leitstelle …"
              className="max-h-(--alo-composer-max) min-h-11 min-w-0 flex-1 resize-none bg-transparent p-2 text-base"
            />
            <button
              type="submit"
              aria-label={retry ? "Versand erneut versuchen" : "Nachricht senden"}
              disabled={!connected || busy || (!retry && !text.trim())}
              className="h-11 w-11 rounded-full bg-white text-lg text-black disabled:opacity-40"
            >
              ↑
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
