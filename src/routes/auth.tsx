import { AloFog } from "@/components/alo/AloFog";
import { lazyPart } from "@/components/alo/lazy-part";
import { Dawn } from "@/components/tutorial/Dawn";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { ALO_AUTH_CONFIG, aloOAuthRedirect } from "@/integrations/supabase/authBackend";
import { ALO_PUBLIC_BACKEND } from "@/integrations/supabase/publicBackendConfig";
import { canShowGuestSignIn } from "@/lib/guest-auth-availability";
import { authMethodVisibility } from "@/lib/auth-methods-display";
import { filmSeen, markFilmSeen } from "@/lib/alo-film";
import { safeNext } from "@/lib/safe-next";
import "@/components/start/try-alo.css";

const AloFilm = lazyPart(
  () => import("@/components/film/AloFilm").then((part) => part.AloFilm),
  // Signing in must never wait for the film.
  { fallback: () => null },
);

const TryAlo = lazyPart(() => import("@/components/start/TryAlo").then((part) => part.TryAlo), {
  // Trying things out may come a moment later, but must not push the form around.
  fallback: () => <div className="try-alo-wait" />,
});

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { next?: string } => ({ next: safeNext(s.next) }),
  head: () => ({
    meta: [
      { title: "Anmelden — Alo" },
      {
        name: "description",
        content: "Melde dich an, um deine Push-Up-Bestwerte geräteübergreifend zu speichern.",
      },
    ],
  }),
  beforeLoad: async ({ search }) => {
    let user = null;
    try {
      const { data } = await supabase.auth.getSession();
      user = data.session?.user ?? null;
    } catch {
      // A transient auth refresh failure must not prevent the sign-in screen.
    }
    if (user) throw redirect({ href: search.next });
  },
  component: AuthPage,
});

const credSchema = z.object({
  email: z.string().trim().email("Ungültige E-Mail").max(255, "Maximal 255 Zeichen"),
  password: z.string().min(6, "Mindestens 6 Zeichen").max(72, "Maximal 72 Zeichen"),
  displayName: z
    .string()
    .trim()
    .min(1, "Bitte gib einen Anzeigenamen ein.")
    .max(60, "Maximal 60 Zeichen")
    .optional(),
});

function AuthPage() {
  const next = Route.useSearch().next ?? "/";
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [guestAvailable, setGuestAvailable] = useState(ALO_AUTH_CONFIG.mode === "lovable");
  useEffect(() => {
    if (ALO_AUTH_CONFIG.mode !== "supabase") return;
    const controller = new AbortController();
    void canShowGuestSignIn(ALO_AUTH_CONFIG.mode, ALO_PUBLIC_BACKEND, controller.signal).then(
      (available) => {
        if (!controller.signal.aborted) setGuestAvailable(available);
      },
    );
    return () => controller.abort();
  }, []);

  const { showProviders, showEmailDivider } = authMethodVisibility(
    ALO_AUTH_CONFIG.providers.length,
    guestAvailable,
  );
  const [showPassword, setShowPassword] = useState(false);
  // The very first start of Alo on this device begins with the film.
  const [film, setFilm] = useState(() => !filmSeen(window.localStorage));

  const access = useRef<HTMLElement>(null);
  const goTo = (wanted: "signin" | "signup") => {
    setMode(wanted);
    setError(null);
    access.current?.scrollIntoView({ block: "start" });
    access.current?.focus({ preventScroll: true });
  };

  const translateAuthError = (raw: string): string => {
    const m = raw.toLowerCase();
    if (m.includes("invalid login credentials") || m.includes("invalid credentials"))
      return "E-Mail oder Passwort ist falsch.";
    if (m.includes("email not confirmed"))
      return "Bitte bestätige zuerst deine E-Mail (Link im Postfach).";
    if (m.includes("user already registered"))
      return "Diese E-Mail ist bereits registriert. Melde dich stattdessen an.";
    if (m.includes("password should be at least"))
      return "Passwort zu kurz — mindestens 6 Zeichen.";
    if (m.includes("rate limit") || m.includes("too many"))
      return "Zu viele Versuche. Bitte warte einen Moment.";
    if (m.includes("anonymous") && m.includes("disabled"))
      return "Der Gastzugang ist gerade nicht verfügbar.";
    if (m.includes("network") || m.includes("failed to fetch"))
      return "Keine Verbindung — prüfe dein Internet.";
    return raw;
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = credSchema.safeParse({
      email,
      password,
      displayName: mode === "signup" ? displayName : undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: {
            emailRedirectTo: window.location.origin + next,
            data: { display_name: parsed.data.displayName },
          },
        });
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (error) throw error;
      }
      window.location.href = next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Anmeldung fehlgeschlagen";
      setError(translateAuthError(msg));
    } finally {
      setLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "apple") => {
    setError(null);
    setLoading(true);
    try {
      if (!ALO_AUTH_CONFIG.providers.includes(provider)) {
        throw new Error("Diese Anmeldemethode ist noch nicht verfügbar.");
      }
      const redirectTo = aloOAuthRedirect(window.location.origin, next);
      if (ALO_AUTH_CONFIG.mode === "supabase") {
        const { error } = await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo },
        });
        if (error) throw error;
      } else if (ALO_AUTH_CONFIG.mode === "lovable") {
        const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: redirectTo });
        if (result.error) throw result.error;
        if (!result.redirected) window.location.href = next;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "OAuth fehlgeschlagen";
      setError(translateAuthError(message));
    } finally {
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    if (!guestAvailable) return;
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInAnonymously({
        options: { data: { display_name: "Gast" } },
      });
      if (error) throw error;
      window.location.href = next;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Gast-Login fehlgeschlagen";
      setError(translateAuthError(message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="studio-auth">
      <div className="studio-entry">
        <div className="studio-cover">
          <Dawn />
          <AloFog tone="night" />
          <div className="studio-cover-top">
            <span>Alo</span>
            <button type="button" onClick={() => goTo("signin")}>
              Zur Anmeldung
            </button>
          </div>
          <p className="studio-cover-line">
            Dein Tag.
            <br />
            Dein Tempo.
          </p>
          <TryAlo onKeep={() => goTo("signup")} />
        </div>
        <section
          ref={access}
          tabIndex={-1}
          aria-label="Zugang"
          className="studio-access alo-glass-card w-full max-w-md"
        >
          <h1>{mode === "signin" ? "Willkommen zurück" : "Konto erstellen"}</h1>
          <p className="mt-2 text-sm">
            Mit einem Konto hast du auf allen Geräten Zugriff auf deine Daten.
          </p>
          {guestAvailable && (
            <>
              <button className="studio-guest" onClick={handleGuest} disabled={loading}>
                Als Gast fortfahren <ArrowRight size={19} aria-hidden />
              </button>
              <details className="mt-2 text-xs leading-relaxed">
                <summary className="cursor-pointer py-1">Wichtige Hinweise zum Gastkonto</summary>
                <p className="py-2">
                  Training ohne E-Mail starten — später im Profil das Konto sichern. Der Zugang gilt
                  nur in diesem Browser auf diesem Gerät. Wenn du dich abmeldest oder Websitedaten
                  löschst, kannst du den Zugang verlieren. Sichere ihn früh unter{" "}
                  <strong>Profil → Konto sichern</strong>. Online-Chat und Wettbewerbe stehen mit
                  einem registrierten Konto zur Verfügung.
                </p>
              </details>
            </>
          )}
          {showProviders && (
            <div className="studio-providers">
              {ALO_AUTH_CONFIG.providers.map((provider) => {
                const name = provider === "google" ? "Google" : "Apple";
                return (
                  <button
                    key={provider}
                    disabled={loading}
                    onClick={() => handleOAuth(provider)}
                    aria-label={`Mit ${name} fortfahren`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          )}
          {showEmailDivider && <div className="studio-divider">oder mit E-Mail</div>}
          <form
            onSubmit={handleEmail}
            className={showEmailDivider ? "space-y-3" : "mt-5 space-y-3"}
          >
            {mode === "signup" && (
              <Field
                label="Anzeigename"
                value={displayName}
                onChange={setDisplayName}
                placeholder="z. B. Alex"
                autoComplete="nickname"
              />
            )}
            <Field
              label="E-Mail"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="du@beispiel.de"
              autoComplete="email"
              required
            />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-muted-foreground">Passwort</span>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  className="w-full rounded-2xl border border-border bg-background/70 px-4 py-4 pr-12 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/25"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute inset-y-0 right-0 px-4 text-sm text-muted-foreground"
                  aria-label={showPassword ? "Passwort verbergen" : "Passwort anzeigen"}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </label>
            {error && (
              <p data-studio-detail="field-error" className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={loading}
              className="studio-submit mt-2 w-full rounded-2xl bg-primary px-5 py-4 text-sm font-bold text-primary-foreground transition active:scale-[0.98] disabled:opacity-60"
            >
              {loading ? "Bitte warten…" : mode === "signin" ? "Anmelden" : "Konto erstellen"}
            </button>
          </form>
          <button
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(null);
            }}
            className="studio-switch mt-4 w-full text-center text-sm font-medium text-muted-foreground hover:text-foreground transition"
          >
            {mode === "signin"
              ? "Noch kein Konto? Jetzt registrieren"
              : "Bereits registriert? Anmelden"}
          </button>
          <button
            type="button"
            onClick={() => setFilm(true)}
            className="studio-switch w-full text-center text-sm font-medium text-muted-foreground hover:text-foreground"
          >
            Was ist Alo? Film ansehen
          </button>
        </section>
      </div>
      {film && (
        <AloFilm
          doneLabel="Los geht’s"
          onDone={() => {
            markFilmSeen(window.localStorage);
            setFilm(false);
          }}
        />
      )}
    </main>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  autoComplete,
  required,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required={required}
        className="w-full rounded-xl border border-border bg-background/60 px-3 py-3 text-sm text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/30"
      />
    </label>
  );
}
