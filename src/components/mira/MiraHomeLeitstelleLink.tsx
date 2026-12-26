import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { getAdminAreaAccess } from "@/lib/admin.functions";

type ConfirmedAccess = { userId: string; granted: true };

/** A convenience link, not an authorization boundary; the destination checks again. */
export function MiraHomeLeitstelleLink({ userId }: { userId: string }) {
  const [access, setAccess] = useState<ConfirmedAccess | null>(null);

  useEffect(() => {
    let generation = 0;
    let active = true;
    const check = () => {
      const request = ++generation;
      setAccess(null);
      if (!userId) return;
      void getAdminAreaAccess()
        .then((granted) => {
          if (active && request === generation && granted === true) {
            setAccess({ userId, granted: true });
          }
        })
        .catch(() => {
          // Fail closed; the Mira conversation remains usable.
        });
    };
    const visibilityChanged = () => {
      if (document.visibilityState === "visible") check();
      else {
        generation++;
        setAccess(null);
      }
    };
    check();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [userId]);

  if (access?.userId !== userId || access.granted !== true) return null;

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
