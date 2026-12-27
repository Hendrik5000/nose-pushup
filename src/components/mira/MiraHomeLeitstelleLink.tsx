import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { getAdminAreaAccessStatus } from "@/lib/admin.functions";
import { resolveLibraryAdminAccess, type AdminAccessStatus } from "@/lib/admin-access-status";
import { createMiraHomeAccessCheck } from "@/lib/mira-home-admin-access";

type ConfirmedAccess = { userId: string; status: AdminAccessStatus };

/** A convenience link, not an authorization boundary; the destination checks again. */
export function MiraHomeLeitstelleLink({ userId }: { userId: string }) {
  const [access, setAccess] = useState<ConfirmedAccess | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = createMiraHomeAccessCheck(userId, getAdminAreaAccessStatus, setAccess);
    const visibilityChanged = () => {
      if (document.visibilityState === "visible") void controller.check();
      else controller.invalidate();
    };
    visibilityChanged();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      controller.dispose();
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [userId, attempt]);

  const status = resolveLibraryAdminAccess(userId, access);
  if (status === "unavailable") {
    return (
      <button
        type="button"
        onClick={() => {
          setAccess(null);
          setAttempt((previous) => previous + 1);
        }}
        className="mx-auto min-h-11 max-w-full rounded-full border border-border px-4 text-xs text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
      >
        Weitere Apps konnten nicht geprüft werden · Erneut prüfen
      </button>
    );
  }
  if (status !== "granted") return null;

  return (
    <a
      href="/admin#admin-leitstelle-title"
      aria-label="Alo Leitstelle öffnen (Admin)"
      className="mx-auto inline-flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
    >
      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Alo Leitstelle</span>
      <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </a>
  );
}
