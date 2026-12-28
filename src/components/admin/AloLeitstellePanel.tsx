import { useCallback, useEffect, useRef, useState } from "react";
import { LeitstelleChatPanel } from "@/components/admin/LeitstelleChatPanel";
import { StudioInbox } from "@/components/mira/StudioInbox";
import "./leitstelle-inbox.css";
import { getLeitstelleChatAvailability } from "@/lib/leitstelle-chat.functions";
import { getAdminLeitstelleDocument } from "@/lib/admin-leitstelle.functions";
import { browserGta6Storage } from "@/lib/gta6-progress";
import { resolveLeitstellePlanTheme } from "@/lib/leitstelle-plan-theme";
import {
  isLeitstelleSave,
  parseLeitstellePlan,
  type LeitstelleTask,
} from "@/lib/admin-leitstelle-policy";

const PLAN_KEY = "admin-leitstelle-plan-v1";

type LeitstelleProps = { userId: string; canAccessAgentMail?: boolean };

export function AloLeitstellePanel(props: LeitstelleProps) {
  // Remount private documents and chat state before rendering another account.
  return <AccountLeitstellePanel key={props.userId} {...props} />;
}

function AccountLeitstellePanel({ userId, canAccessAgentMail = false }: LeitstelleProps) {
  const [document, setDocument] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [agentMailOpen, setAgentMailOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatAvailable, setChatAvailable] = useState(false);
  const [chatCheck, setChatCheck] = useState<"checking" | "ready" | "unavailable" | "error">(
    "checking",
  );
  const [chatRetry, setChatRetry] = useState(0);
  const [planTheme, setPlanTheme] = useState<"light" | "dark">("dark");
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-color-scheme: dark)");
    const sync = () => {
      const current = window.getComputedStyle(window.document.documentElement).colorScheme;
      setPlanTheme(resolveLeitstellePlanTheme(current, media?.matches ?? true));
    };
    sync();
    window.addEventListener("np-theme-change", sync);
    media?.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("np-theme-change", sync);
      media?.removeEventListener?.("change", sync);
    };
  }, []);
  const showAgentMail = canAccessAgentMail && agentMailOpen;
  const showChat = chatAvailable && chatOpen;
  const showPlan = !showAgentMail && !showChat;
  // Chat and StudioInbox retain their existing dark surfaces. The isolated plan
  // follows the app's selected scheme without exposing or remounting its document.
  const lightPlan = showPlan && planTheme === "light";
  const navButtonTone = (selected: boolean) =>
    lightPlan
      ? selected
        ? "bg-black text-white"
        : "text-neutral-700"
      : selected
        ? "bg-white text-black"
        : "text-neutral-300";
  const selectSection = (section: "plan" | "chat" | "mail") => {
    if (section === "chat" && !chatAvailable) return;
    if (section === "mail" && !canAccessAgentMail) return;
    setChatOpen(section === "chat");
    setAgentMailOpen(section === "mail");
  };
  const frame = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const token = useRef("");
  const storageAvailable = useRef(false);
  const generation = useRef(0);

  const close = () => {
    generation.current++;
    token.current = "";
    storageAvailable.current = false;
    setDocument(null);
    setAgentMailOpen(false);
    setChatOpen(false);
    setChatAvailable(false);
    setChatCheck("checking");
    setLoading(false);
  };

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      const current = frame.current?.contentWindow ?? null;
      const save = isLeitstelleSave(event, current, token.current);
      if (!current || !token.current || !save) return;
      let ok = false;
      if (storageAvailable.current) {
        try {
          const storage = browserGta6Storage(userId);
          if (storage) {
            storage.setItem(PLAN_KEY, JSON.stringify(save.tasks));
            ok = true;
          }
        } catch {
          storageAvailable.current = false;
        }
      }
      current.postMessage(
        { type: "alo:leitstelle:saved:v1", token: token.current, request: save.request, ok },
        "*",
      );
    };
    window.addEventListener("message", receive);
    return () => {
      window.removeEventListener("message", receive);
      generation.current++;
      token.current = "";
      storageAvailable.current = false;
    };
  }, [userId]);

  const open = useCallback(async () => {
    const request = ++generation.current;
    setError(false);
    setLoading(true);
    try {
      const content = await getAdminLeitstelleDocument();
      if (request !== generation.current) return;
      token.current = crypto.randomUUID();
      setDocument(content);
    } catch {
      if (request === generation.current) setError(true);
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const openFromLink = () => {
      if (window.location.hash === "#admin-leitstelle-title") void open();
    };
    openFromLink();
    window.addEventListener("hashchange", openFromLink);
    return () => window.removeEventListener("hashchange", openFromLink);
  }, [open]);

  useEffect(() => {
    const modal = dialog.current;
    if (!document || !modal) return;
    if (!modal.open) modal.showModal();
    return () => {
      if (modal.open) modal.close();
    };
  }, [document]);

  useEffect(() => {
    let active = true;
    setChatAvailable(false);
    setChatCheck("checking");
    if (!document) return;
    void getLeitstelleChatAvailability()
      .then(({ available }) => {
        if (!active) return;
        setChatAvailable(available === true);
        setChatCheck(available === true ? "ready" : available === false ? "unavailable" : "error");
      })
      .catch(() => {
        if (!active) return;
        setChatAvailable(false);
        setChatCheck("error");
      });
    return () => {
      active = false;
    };
  }, [document, userId, chatRetry]);

  useEffect(() => {
    if (!chatAvailable) setChatOpen(false);
  }, [chatAvailable]);
  useEffect(() => {
    if (!canAccessAgentMail) setAgentMailOpen(false);
  }, [canAccessAgentMail]);

  const initialize = () => {
    const current = frame.current?.contentWindow;
    if (!current || !token.current) return;
    let tasks: LeitstelleTask[] = [];
    let failed = false;
    try {
      const storage = browserGta6Storage(userId);
      if (!storage) throw new Error("Storage unavailable");
      const raw = storage.getItem(PLAN_KEY);
      const parsed = raw === null ? [] : parseLeitstellePlan(JSON.parse(raw));
      if (!parsed) throw new Error("Invalid plan");
      tasks = parsed;
      storageAvailable.current = true;
    } catch {
      failed = true;
      storageAvailable.current = false;
    }
    current.postMessage(
      { type: "alo:leitstelle:init:v1", token: token.current, tasks, error: failed },
      "*",
    );
  };

  return (
    <section aria-labelledby="admin-leitstelle-title" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="admin-leitstelle-title" className="text-xl font-semibold">
            Alo Leitstelle
          </h2>
          <p className="text-sm text-muted-foreground">Projektübersicht, nur für Admins.</p>
        </div>
        <button
          type="button"
          className="alo-btn min-h-11"
          disabled={loading}
          onClick={document ? close : () => void open()}
        >
          {loading ? "Zugriff prüfen …" : document ? "Schließen" : "Leitstelle öffnen"}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          Leitstelle konnte nicht geladen werden. Adminzugriff prüfen.
        </p>
      )}
      {document && (
        <dialog
          ref={dialog}
          aria-label="Alo Leitstelle"
          style={{ colorScheme: lightPlan ? "light" : "dark" }}
          className={`fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none border-0 p-0 ${lightPlan ? "bg-white text-black" : "bg-black text-white"}`}
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
        >
          <div className="flex h-full min-h-0 flex-col">
            <header className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
              <span className="text-sm font-semibold">Leitstelle</span>
              <button
                type="button"
                className={`min-h-11 rounded-full px-4 text-sm font-medium ${lightPlan ? "bg-black/10" : "bg-white/10"}`}
                onClick={close}
              >
                Schließen
              </button>
            </header>
            <iframe
              ref={frame}
              title="Alo Leitstelle"
              sandbox="allow-scripts allow-forms allow-downloads allow-modals allow-popups"
              referrerPolicy="no-referrer"
              srcDoc={document}
              onLoad={initialize}
              hidden={showAgentMail || (chatAvailable && chatOpen)}
              style={{ colorScheme: planTheme }}
              className={`min-h-0 w-full flex-1 border-0 ${planTheme === "light" ? "bg-white" : "bg-black"}`}
            />
            {chatAvailable && chatOpen && (
              <div className="min-h-0 flex-1">
                <LeitstelleChatPanel key={userId} ownId={userId} canManage={canAccessAgentMail} />
              </div>
            )}
            {showAgentMail && (
              <div className="leitstelle-agent-mail min-h-0 flex-1 overflow-y-auto px-4 pb-4">
                <p className="my-3 text-sm text-neutral-300">
                  Nur freigegebene Agenten und Aufträge. Eine Zuweisung im Plan sendet noch keinen
                  Auftrag.
                </p>
                <StudioInbox key={userId} />
              </div>
            )}
            {chatCheck !== "ready" && (
              <div
                className={`flex shrink-0 items-center justify-between gap-2 px-4 text-xs ${lightPlan ? "text-neutral-700" : "text-neutral-300"}`}
              >
                <p role="status">
                  {chatCheck === "checking"
                    ? "Chat wird geprüft …"
                    : chatCheck === "unavailable"
                      ? "Chat in dieser Umgebung nicht verfügbar."
                      : "Chat konnte nicht geprüft werden."}
                </p>
                {chatCheck !== "checking" && (
                  <button
                    type="button"
                    className="min-h-11 shrink-0 rounded-full px-3 text-current focus-visible:outline focus-visible:outline-current"
                    onClick={() => setChatRetry((value) => value + 1)}
                  >
                    Erneut prüfen
                  </button>
                )}
              </div>
            )}
            <nav
              aria-label="Leitstellenbereiche"
              className="shrink-0 bg-inherit px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
            >
              <div
                className={`mx-auto flex max-w-md gap-1 rounded-full p-1 ${lightPlan ? "bg-neutral-100" : "bg-neutral-900"}`}
              >
                <button
                  type="button"
                  aria-pressed={showPlan}
                  onClick={() => selectSection("plan")}
                  className={`min-h-11 min-w-0 flex-1 rounded-full px-2 text-sm font-medium focus-visible:outline focus-visible:outline-current ${navButtonTone(showPlan)}`}
                >
                  Plan
                </button>
                {chatAvailable && (
                  <button
                    type="button"
                    aria-pressed={showChat}
                    onClick={() => selectSection("chat")}
                    className={`min-h-11 min-w-0 flex-1 rounded-full px-2 text-sm font-medium focus-visible:outline focus-visible:outline-current ${navButtonTone(showChat)}`}
                  >
                    Chat
                  </button>
                )}
                {canAccessAgentMail && (
                  <button
                    type="button"
                    aria-pressed={showAgentMail}
                    onClick={() => selectSection("mail")}
                    className={`min-h-11 min-w-0 flex-1 rounded-full px-2 text-sm font-medium focus-visible:outline focus-visible:outline-current ${navButtonTone(showAgentMail)}`}
                  >
                    Postfach
                  </button>
                )}
              </div>
            </nav>
          </div>
        </dialog>
      )}
    </section>
  );
}
