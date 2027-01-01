import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { AloErrorBoundary } from "@/components/AloErrorBoundary";
import { AloHomeLink } from "@/components/AloHomeLink";
import { HomeAppMenuSidebar } from "@/components/HomeAppMenuLayout";
import { FeatureReleaseDigestPanel } from "@/components/admin/FeatureReleaseDigestPanel";
import { AloLeitstellePanel } from "@/components/admin/AloLeitstellePanel";
import { SharedApinexPanel } from "@/components/admin/SharedApinexPanel";
import { ContentReports } from "@/components/social/ContentReports";
import { SocialArea } from "@/components/social/SocialArea";
import { markAdminAccessDeniedNotice } from "@/lib/admin-access-notice";
import {
  getAdminAreaAccess,
  getAdminRoleManagement,
  grantAdminAccess,
  revokeAdminAccess,
  type AdminRoleManagementResult,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Administration — Alo" },
      {
        name: "description",
        content: "Verwaltung und berechtigter Zugriff auf die Alo-Leitstelle.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  ssr: false,
  beforeLoad: async () => {
    if (!(await getAdminAreaAccess())) {
      markAdminAccessDeniedNotice(() => window.sessionStorage);
      throw redirect({ to: "/" });
    }
  },
  component: AdminOverview,
});

function AdminOverview() {
  const { user } = Route.useRouteContext();
  const [roleAccess, setRoleAccess] = useState<AdminRoleManagementResult | null>(null);
  const [roleLoadError, setRoleLoadError] = useState(false);
  const [roleActionError, setRoleActionError] = useState("");
  const [roleActionNotice, setRoleActionNotice] = useState("");
  const [targetUserId, setTargetUserId] = useState("");
  const [roleMutationPending, setRoleMutationPending] = useState(false);

  useEffect(() => {
    let active = true;
    void getAdminRoleManagement()
      .then((result) => {
        if (active) setRoleAccess(result);
      })
      .catch(() => {
        if (active) setRoleLoadError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshRoleAccess() {
    const result = await getAdminRoleManagement();
    setRoleAccess(result);
    if (!result.canManage) throw new Error("Not authorized");
  }

  async function handleGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRoleMutationPending(true);
    setRoleActionError("");
    setRoleActionNotice("");
    try {
      await grantAdminAccess({ data: { userId: targetUserId.trim() } });
      await refreshRoleAccess();
      setTargetUserId("");
      setRoleActionNotice("Adminzugriff wurde vergeben.");
    } catch {
      setRoleActionError("Adminzugriff konnte nicht vergeben werden. Bitte die Konto-ID prüfen.");
    } finally {
      setRoleMutationPending(false);
    }
  }

  async function handleRevoke(userId: string) {
    if (!window.confirm(`Adminzugriff für ${userId} wirklich entziehen?`)) return;
    setRoleMutationPending(true);
    setRoleActionError("");
    setRoleActionNotice("");
    try {
      await revokeAdminAccess({ data: { userId } });
      await refreshRoleAccess();
      setRoleActionNotice("Adminzugriff wurde entzogen.");
    } catch {
      setRoleActionError("Adminzugriff konnte nicht entzogen werden.");
    } finally {
      setRoleMutationPending(false);
    }
  }

  return (
    <main className="alo-admin-page mx-auto w-full max-w-6xl space-y-6 px-4 pb-24 pt-5">
      <AloHomeLink />
      <header className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-border bg-background text-foreground">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Admin</h1>
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            Leitstelle und Projektverwaltung.
          </p>
          <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
            {roleLoadError
              ? "Zugriffsdetails konnten nicht geladen werden."
              : roleAccess === null
                ? "Zugriffsdetails werden geprüft …"
                : roleAccess.canManage
                  ? "Rollenverwaltung verfügbar"
                  : "Adminzugriff · ohne Rollenverwaltung"}
          </p>
        </div>
      </header>

      <div
        className={
          roleAccess?.canManage
            ? "grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start"
            : "min-w-0"
        }
      >
        {roleAccess?.canManage ? (
          <HomeAppMenuSidebar
            ariaLabel="Admin-Navigation"
            className="rounded-3xl border border-border bg-card/45 p-4 lg:sticky lg:top-6"
          >
            <p className="text-xs font-semibold text-muted-foreground">Bereiche</p>
            <nav aria-label="Admin-Bereiche" className="mt-3 flex flex-wrap gap-2 lg:flex-col">
              <a
                href="#admin-leitstelle-title"
                className="inline-flex min-h-11 items-center rounded-xl border border-border/70 bg-background/50 px-4 py-2 text-sm font-semibold text-foreground"
              >
                Leitstelle
              </a>
              <a
                href="#feature-release-digest-title"
                className="inline-flex min-h-11 items-center rounded-xl border border-border/70 bg-background/50 px-4 py-2 text-sm font-semibold text-foreground transition hover:border-foreground/30 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 lg:w-full"
              >
                Feature-Digest
              </a>
              {roleAccess?.canManage && (
                <a
                  href="#admin-role-management-title"
                  className="inline-flex min-h-11 items-center rounded-xl border border-border/70 bg-background/50 px-4 py-2 text-sm font-semibold text-foreground transition hover:border-foreground/30 hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 lg:w-full"
                >
                  Adminzugriffe
                </a>
              )}
            </nav>
          </HomeAppMenuSidebar>
        ) : null}
        <div className="min-w-0 space-y-6">
          <AloErrorBoundary section="Leitstelle" key={`leitstelle-${user.id}`}>
            <AloLeitstellePanel
              key={user.id}
              userId={user.id}
              canAccessAgentMail={roleAccess?.canManage === true}
            />
          </AloErrorBoundary>
          <AloErrorBoundary section="Gemeinsamer KI-Zugang" key={`apinex-${user.id}`}>
            <SharedApinexPanel key={user.id} />
          </AloErrorBoundary>
          <AloErrorBoundary section="Feature-Digest" key={`digest-${user.id}`}>
            <FeatureReleaseDigestPanel />
          </AloErrorBoundary>
          <SocialArea>
            <AloErrorBoundary section="Gemeldete Inhalte" key={`reports-${user.id}`}>
              <ContentReports />
            </AloErrorBoundary>
          </SocialArea>

          {roleLoadError && (
            <p className="text-sm text-destructive" role="alert">
              Adminrollen konnten nicht geladen werden.
            </p>
          )}

          {roleAccess?.canManage && (
            <section
              aria-labelledby="admin-role-management-title"
              className="rounded-3xl border border-border bg-card/45 p-5 sm:p-7"
            >
              <h2 id="admin-role-management-title" className="text-lg font-semibold">
                Adminzugriffe verwalten
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Nur du kannst Adminzugriff vergeben oder entziehen. Verwende dafür die Alo-Konto-ID.
              </p>

              <form className="mt-5 flex flex-col gap-3 sm:flex-row" onSubmit={handleGrant}>
                <label className="sr-only" htmlFor="admin-target-user-id">
                  Alo-Konto-ID für neuen Adminzugriff
                </label>
                <input
                  id="admin-target-user-id"
                  autoComplete="off"
                  className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                  maxLength={36}
                  onChange={(event) => setTargetUserId(event.target.value)}
                  pattern="[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}"
                  placeholder="Alo-Konto-ID (UUID)"
                  required
                  value={targetUserId}
                />
                <button
                  className="alo-btn min-h-11 shrink-0"
                  disabled={roleMutationPending}
                  type="submit"
                >
                  Adminzugriff gewähren
                </button>
              </form>

              {roleActionError && (
                <p className="mt-4 text-sm text-destructive" role="alert">
                  {roleActionError}
                </p>
              )}
              {roleActionNotice && (
                <p className="mt-4 text-sm text-foreground" aria-live="polite">
                  {roleActionNotice}
                </p>
              )}

              <h3 className="mt-7 flex items-center justify-between text-sm font-semibold">
                Aktuelle Admin-Konten{" "}
                <span className="manage-count">{roleAccess.assignments.length}</span>
              </h3>
              {roleAccess.assignments.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">Keine Admin-Konten gefunden.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {roleAccess.assignments.map((assignment) => (
                    <li
                      key={assignment.userId}
                      className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-background/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <code className="break-all text-sm text-foreground">
                          {assignment.userId}
                        </code>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Admin seit {new Date(assignment.grantedAt).toLocaleString("de-DE")}
                        </p>
                      </div>
                      {assignment.canRevoke ? (
                        <button
                          aria-label={`Adminzugriff für ${assignment.userId} entziehen`}
                          className="alo-btn min-h-10 shrink-0"
                          disabled={roleMutationPending}
                          onClick={() => void handleRevoke(assignment.userId)}
                          type="button"
                        >
                          Entziehen
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-muted-foreground">
                          Eigener Zugriff
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
