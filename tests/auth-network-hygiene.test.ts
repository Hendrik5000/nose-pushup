import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { authRedirectHref } from "../src/lib/safe-next.ts";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const authenticatedRoute = read("routes/_authenticated/route.tsx");
const authRoute = read("routes/auth.tsx");
const authSession = read("lib/alo-auth-session.ts");
const rootRoute = read("routes/__root.tsx");
const notificationsHook = read("hooks/useNotifications.ts");
const homeRoute = read("routes/_authenticated/index.tsx");
const readinessHook = read("hooks/useReadiness.ts");
const trainingRoute = read("routes/_authenticated/training.tsx");
const exercisesRoute = read("routes/_authenticated/exercises.tsx");
const healthRoute = read("routes/_authenticated/health.tsx");
const smartwatchPanel = read("components/SmartwatchPanel.tsx");
const trainingDashboard = read("components/TrainingDashboard.tsx");
const miraPage = read("components/mira/SuperAiPage.tsx");
const miraRoute = read("routes/_authenticated/ai.tsx");
const coachRoute = read("routes/_authenticated/coach.tsx");

test("authenticated route uses its persisted client session for the UI gate", () => {
  assert.match(authenticatedRoute, /supabase\.auth\.getSession\(\)/);
  assert.doesNotMatch(authenticatedRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(authenticatedRoute, /useNotifications\(user\.id\)/);
  assert.match(authenticatedRoute, /resolveAloRouteSession\(async \(\) =>/);
  assert.match(authenticatedRoute, /return error \? null : \(data.session\?\.user \?\? null\)/);
  assert.match(authSession, /catch\s*\{\s*user = null;/);
});

test("unauthenticated protected routes return to their safe internal destination after sign-in", () => {
  assert.match(authenticatedRoute, /beforeLoad: async \(\{ location \}\) =>/);
  assert.match(
    authenticatedRoute,
    /if \(!session\) throw redirect\(\{ href: authRedirectHref\(location\.href\) \}\);/,
  );
  assert.equal(authRedirectHref("/ai"), "/auth?next=%2Fai");
  assert.equal(
    authRedirectHref("/chat?conversation=latest#reply"),
    "/auth?next=%2Fchat%3Fconversation%3Dlatest%23reply",
  );
  assert.equal(authRedirectHref("//attacker.example/steal"), "/auth?next=%2F");
  assert.equal(authRedirectHref("https://attacker.example/steal"), "/auth?next=%2F");
});

test("sign-in redirect and optional root theme do not force auth user fetches", () => {
  assert.match(authRoute, /supabase\.auth\.getSession\(\)/);
  assert.doesNotMatch(authRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(
    authRoute,
    /const handleOAuth = async[\s\S]*?try \{[\s\S]*?signInWithOAuth[\s\S]*?catch \(err\)[\s\S]*?translateAuthError[\s\S]*?finally \{[\s\S]*?setLoading\(false\)/,
  );
  assert.match(rootRoute, /supabase\.auth\.getSession\(\)/);
  assert.doesNotMatch(rootRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(rootRoute, /Theme loading is optional/);
});

test("Home and the training app reuse the authenticated route user without extra user fetches", () => {
  assert.match(homeRoute, /const \{ user \} = authenticatedRoute\.useRouteContext\(\)/);
  assert.doesNotMatch(homeRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(trainingRoute, /const \{ user \} = Route\.useRouteContext\(\)/);
  assert.match(trainingRoute, /<TrainingDashboard user=\{user\} \/>/);
  assert.doesNotMatch(trainingDashboard, /supabase\.auth\.getUser\(\)/);
  assert.match(trainingDashboard, /useReadiness\(\{ userId: user\.id, streak \}\)/);
  assert.doesNotMatch(homeRoute, /useReadiness|\.from\("workouts"\)|\.from\("health_entries"\)/);
  assert.match(exercisesRoute, /const \{ user \} = Route\.useRouteContext\(\)/);
  assert.match(exercisesRoute, /\.eq\("id", user\.id\)/);
  assert.doesNotMatch(exercisesRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(healthRoute, /const \{ user \} = Route\.useRouteContext\(\)/);
  assert.doesNotMatch(healthRoute, /supabase\.auth\.getUser\(\)/);
  assert.match(healthRoute, /localDateKey\(new Date\(\)\)/);
  assert.match(smartwatchPanel, /getUserId: async \(\) => userId/);
  assert.doesNotMatch(smartwatchPanel, /supabase\.auth\.getUser\(\)/);
  assert.match(readinessHook, /userId: string/);
  assert.doesNotMatch(readinessHook, /supabase\.auth\.getUser\(\)/);
});

test("background notifications reuse the authenticated user id and contain transient request failures", () => {
  assert.match(notificationsHook, /useNotifications\(userId: string\)/);
  assert.doesNotMatch(notificationsHook, /supabase\.auth\.getUser\(\)/);
  // Both readers throw on a failed request, and the hook catches that.
  for (const reader of ["home-profile", "daily-goal"])
    assert.match(readFileSync(`src/lib/${reader}.ts`, "utf8"), /if \(error\) throw error;/);
  assert.match(notificationsHook, /\} catch \{\s*\/\/ The reminder is best-effort/);
  assert.match(notificationsHook, /best-effort/);
});

test("Mira and Coach reuse the authenticated route user instead of fetching it again", () => {
  assert.match(miraRoute, /const \{ user \} = Route\.useRouteContext\(\)/);
  assert.match(miraRoute, /<SuperAiPage sketchLayout userId=\{user\.id\} \/>/);
  assert.match(coachRoute, /const \{ user \} = Route\.useRouteContext\(\)/);
  assert.match(coachRoute, /<SuperAiPage userId=\{user\.id\} \/>/);
  assert.match(miraPage, /userId: string/);
  assert.doesNotMatch(miraPage, /supabase\.auth\.getUser\(\)/);
});
