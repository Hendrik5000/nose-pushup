import { useEffect, useRef, useState } from "react";
import { getAdminLeitstelleDocument } from "@/lib/admin-leitstelle.functions";
import { browserGta6Storage } from "@/lib/gta6-progress";
import {
  isLeitstelleSave,
  parseLeitstellePlan,
  type LeitstelleTask,
} from "@/lib/admin-leitstelle-policy";

const PLAN_KEY = "admin-leitstelle-plan-v1";

export function AloLeitstellePanel({ userId }: { userId: string }) {
  const [document, setDocument] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const token = useRef("");
  const storageAvailable = useRef(false);
  const generation = useRef(0);

  const close = () => {
    generation.current++;
    token.current = "";
    storageAvailable.current = false;
    setDocument(null);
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

  async function open() {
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
  }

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
        <iframe
          ref={frame}
          title="Alo Leitstelle"
          sandbox="allow-scripts allow-forms allow-downloads allow-modals allow-popups"
          referrerPolicy="no-referrer"
          srcDoc={document}
          onLoad={initialize}
          className="h-[75dvh] min-h-[480px] w-full rounded-2xl border border-border bg-black"
        />
      )}
    </section>
  );
}
