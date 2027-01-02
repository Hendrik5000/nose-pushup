import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SportPageIntro, SportSectionLabel } from "../src/components/SportPageIntro";
import { DESIGN_STYLES, isDesignStyleId } from "../src/lib/design-style";

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");

test("all six Alo design styles remain selectable while the retired ID stays migratable", () => {
  assert.deepEqual(
    DESIGN_STYLES.map((style) => style.id),
    ["soft", "compact", "editorial", "studio", "hig", "performance"],
  );
  assert.deepEqual(
    DESIGN_STYLES.map((style) => style.label),
    ["Klassisch", "Kompakt", "Editorial", "Studio", "Apple HIG", "Performance"],
  );
  for (const legacyId of [
    "soft",
    "compact",
    "editorial",
    "studio",
    "performance",
    "legacy-performance",
  ]) {
    assert.ok(isDesignStyleId(legacyId), `${legacyId} remains readable for migration`);
  }
  const picker = read("components/DesignStylePicker.tsx");
  assert.match(picker, /DESIGN_STYLES\.map/);
});

test("new page structures are shared across training, health, community, account and public pages", () => {
  const pages = [
    "_authenticated/exercises.tsx",
    "_authenticated/programs.tsx",
    "_authenticated/calisthenics.tsx",
    "_authenticated/run.tsx",
    "_authenticated/workout.$exerciseId.tsx",
    "_authenticated/cali-workout.$skillId.tsx",
    "_authenticated/battle.index.tsx",
    "_authenticated/battle.$id.tsx",
    "_authenticated/battle-league.tsx",
    "_authenticated/clubs.tsx",
    "_authenticated/leaderboard.tsx",
    "_authenticated/season.tsx",
    "_authenticated/ai.tsx",
    "_authenticated/health.tsx",
    "_authenticated/profile-page-impl.tsx",
    "auth.tsx",
    "u.$slug.tsx",
  ];
  for (const page of pages) {
    const source = read(
      page === "_authenticated/ai.tsx" ? "components/mira/SuperAiPage.tsx" : `routes/${page}`,
    );
    if (page === "_authenticated/leaderboard.tsx" || page === "_authenticated/battle-league.tsx") {
      assert.match(source, /<header className="alo-rank-header">/);
      // The first three places stand on a podium inside the one shared list.
      assert.match(source, /<Standings/);
      continue;
    }
    if (page === "_authenticated/season.tsx") {
      assert.match(source, /<AppPageHeader\s+titleId="season-title"/);
      assert.match(source, /<summary>Saison-Rangliste/);
      continue;
    }
    if (page === "_authenticated/battle.$id.tsx") {
      // One head and one set of parts for every state of a battle, the same in all styles.
      for (const part of ["AppPageHeader title={format}", "WaitingRoom", "Fight", "FightResult"])
        assert.ok(source.includes(`<${part}`), `${page}: ${part}`);
      continue;
    }
    if (page === "_authenticated/workout.$exerciseId.tsx") {
      // Counting, typing in and the open draft share one view and one head in every style.
      for (const part of ["WorkoutRing", "EffortPanel", "WorkoutResult", "SetList"])
        assert.ok(source.includes(`<${part}`), `${page}: ${part}`);
      assert.doesNotMatch(source, /sport-only|classic-only|DesignView/);
      continue;
    }
    if (page === "_authenticated/cali-workout.$skillId.tsx") {
      // One view for every design style, from the first set to the result.
      for (const part of ["AppPageHeader", "CaliStage", "EffortPanel", "CaliRest", "CaliDone"])
        assert.ok(source.includes(`<${part}`), `${page}: ${part}`);
      assert.doesNotMatch(source, /sport-only|classic-only|DesignView/);
      continue;
    }
    if (page === "_authenticated/clubs.tsx") {
      assert.match(source, /<AppPageHeader\s+titleId="clubs-title"/);
      assert.match(source, /<ClubFold title="Mitglieder diese Woche"/);
      continue;
    }
    if (page === "_authenticated/exercises.tsx") {
      // The compact exercise library is the same in every design style.
      assert.match(source, /<h1 className="sr-only">Übungen<\/h1>/);
      assert.match(source, /<ExerciseLibrary /);
      assert.doesNotMatch(source, /SportPageIntro|classic-only|sport-only|DesignView/);
      continue;
    }
    if (page === "_authenticated/programs.tsx") {
      // The programme, including ongoing set/pause state, has one view in every style.
      assert.match(source, /<AppPageHeader title="Programme" \/>/);
      assert.match(source, /<ProgramRun/);
      assert.match(source, /<ProgramCards/);
      assert.doesNotMatch(source, /SportPageIntro|classic-only|sport-only|DesignView/);
      continue;
    }
    if (page === "_authenticated/run.tsx") {
      assert.match(source, /<AppPageHeader\s+title="Laufen"/);
      assert.equal((source.match(/\{runHeader\}/g) ?? []).length, 2);
      continue;
    }
    if (page === "auth.tsx") {
      assert.match(source, /studio-auth/);
      assert.match(source, /onClick=\{handleGuest\}/);
      assert.match(source, /studio-providers/);
      continue;
    }
    if (page === "_authenticated/profile-page-impl.tsx") {
      assert.match(
        source,
        /<AppPageHeader\s+title=\{title\}/,
        `${page}: must use the shared header`,
      );
      assert.equal(
        (source.match(/<SettingsPageHeader\s/g) ?? []).length,
        2,
        `${page}: both styles`,
      );
    } else {
      assert.match(source, /SportPageIntro/, `${page}: must use the new structural introduction`);
    }
    assert.match(source, /classic-only/, `${page}: must preserve the original presentation`);
  }
  assert.match(read("components/chat/LocalChatShell.tsx"), /sport-/);
  assert.match(read("components/TrainingDashboard.tsx"), /training-progress/);
  assert.match(read("components/TrainingDashboard.tsx"), /sport-shortcuts/);
});

test("new and old markup are mutually exclusive without rewriting saved appearance or widget choices", () => {
  const css = read("sport.css");
  assert.match(
    css,
    /html:not\(\[data-design-style="performance"\]\) \.sport-only\s*\{\s*display:\s*none\s*!important/,
  );
  assert.match(
    css,
    /html\[data-design-style="performance"\] \.classic-only\s*\{\s*display:\s*none\s*!important/,
  );
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width:\s*767px/);
  const styleStorage = read("lib/design-style.ts");
  assert.doesNotMatch(
    styleStorage,
    /removeItem|clear\(|np-dashboard|np-theme|np-navigation-layout/,
  );
  const root = read("routes/__root.tsx");
  assert.ok(root.indexOf("href: sportCss") > root.indexOf("href: appCss"));
});

test("performance training app puts today's workout before status metrics and keeps widget sizing responsive", () => {
  const home = read("components/TrainingDashboard.tsx");
  assert.match(home, /sport-dashboard-title">Heute trainieren/);
  assert.equal((home.match(/<PlanGoalNote/g) ?? []).length, 1);
  assert.match(
    home,
    /Dieser Startplan:[\s\S]*?ein Schritt zum Tagesziel[\s\S]*?nicht für eine einzelne Einheit/,
  );
  assert.match(home, /Nasenmodus: Tippe den Zähler mit der Nase an/);
  assert.doesNotMatch(home, /aria-label="Dein Trainingsstatus"|Fortschritt öffnen/);
  assert.equal((home.match(/aria-label="Trainingsfortschritt"/g) ?? []).length, 1);
  assert.match(
    home,
    /todayProgress.measured \? `\$\{todayReps\} \/ \$\{goal\}` : todayProgress.label/,
  );
  assert.ok(
    home.indexOf('className="alo-home-intro"') > home.indexOf("<TodayPlan"),
    "the look at the day follows the plan",
  );
  assert.ok(home.indexOf("<TodayPlan") < home.indexOf('aria-label="Trainingsbereiche"'));
  assert.doesNotMatch(home, /className="sport-only sport-shortcuts"/);
  const statsWidget = home.slice(home.indexOf('case "statsRing"'), home.indexOf('case "reminder"'));
  assert.match(statsWidget, /Bestwert, Schritte & Level/);
  assert.doesNotMatch(statsWidget, /Wdh\. heute|Trainingsserie|Tagesziel/);
  // Both styles share one plan, so there is one place to start and to choose how to count.
  assert.equal((home.match(/<TodayPlan/g) ?? []).length, 1);
  const plan = read("components/training/TodayPlan.tsx");
  assert.match(plan, /role="group" aria-label="Zählmethode"/);
  assert.match(plan, /aria-pressed=\{mode === id\}/);

  const dashboard = read("components/dashboard/DashboardGrid.tsx");
  assert.match(dashboard, /data-widget-size=\{item\.size\}/);

  const styles = read("sport.css");
  assert.match(styles, /grid-template-columns: minmax\(0, 1fr\) !important/);
  assert.match(styles, /@media \(min-width: 720px\)/);
  assert.match(styles, /@media \(min-width: 1200px\)/);
  assert.match(styles, /grid-column: span 3 !important/);
  assert.match(read("routes/_authenticated/route.tsx"), /<AppNavigation \/>/);
  const install = read("routes/__root.tsx");
  assert.match(install, /aria-label="App installieren"[\s\S]*border-border/);
  const installHint = install.slice(
    install.indexOf('aria-label="App installieren"'),
    install.indexOf("<OfflineBanner />"),
  );
  assert.doesNotMatch(installHint, /fixed|absolute|z-40/);
  assert.match(installHint, /<details[\s\S]*<summary[\s\S]*min-h-11/);
  assert.ok(install.indexOf("<Outlet />") < install.indexOf('aria-label="App installieren"'));
  assert.match(install, /sessionStorage.getItem\("alo-install-hint-dismissed"\)/);
  assert.match(install, /sessionStorage.setItem\("alo-install-hint-dismissed", "1"\)/);
  assert.match(install, /aria-label="Installationshinweis schließen"/);
});

test("performance AI coach has focused subviews, task-first entry points and keeps the classic view", () => {
  const ai = read("components/mira/SuperAiPage.tsx");
  const settingsControls = read("components/mira/MiraAppSettingsControls.tsx");
  assert.match(ai, /<DesignView variant="classic">/);
  assert.match(ai, /<DesignView variant="sport">/);
  assert.match(ai, /Mira-Bereiche/);
  assert.match(ai, /Ideen entwickeln/);
  assert.match(ai, /Mira fragen/);
  assert.match(ai, /Schnelle Einstiege/);
  assert.match(ai, /Weitere Aufgaben/);
  assert.match(ai, /Deine Chats/);
  assert.match(ai, /Chats durchsuchen/);
  assert.match(ai, /Mit Trainingsplan/);
  assert.match(ai, /filteredSessions\.map/);
  assert.match(ai, /onProviderSaved=\{\(\) => refreshProviderStatus/);
  assert.match(
    settingsControls,
    /<AiProviderSettings userId=\{userId\} onSaved=\{onProviderSaved\} compactRoute \/>/,
  );
  assert.match(ai, /sport-chat-stage/);
  assert.match(ai, /sport-chat-composer/);
  assert.match(ai, /sport-ai-chat-mode/);

  const styles = read("sport.css");
  assert.match(styles, /sport-ai-hub/);
  assert.match(styles, /sport-ai-primary-actions/);
  assert.match(styles, /sport-ai-chat-grid/);
  assert.match(styles, /safe-area-inset-bottom/);
  assert.match(styles, /font-size: 0\.7rem/);
  assert.match(styles, /sport-ai-chat-main[\s\S]*max-height: calc\(100dvh - 12rem\)/);
  assert.match(styles, /sport-chat-composer[\s\S]*position: sticky/);
  assert.match(styles, /sport-ai-chat-mode[\s\S]*height: min\(50dvh, 26rem\)/);
});

test("sport page components render semantic content and permit real data actions", () => {
  const intro = renderToStaticMarkup(
    createElement(SportPageIntro, {
      eyebrow: "Training",
      title: "Dein Fokus",
      description: "Deine echte Trainingsübersicht.",
      children: createElement("a", { href: "/exercises" }, "Übungen öffnen"),
    }),
  );
  assert.match(intro, /<h1>Dein Fokus<\/h1>/);
  assert.match(intro, /href="\/exercises"/);
  assert.match(intro, /sport-only/);
  const section = renderToStaticMarkup(
    createElement(SportSectionLabel, { number: "01", children: "Fortschritt" }),
  );
  assert.match(section, /<h2>Fortschritt<\/h2>/);
});

test("home hub exposes every existing feature group formerly listed in the shared menu", () => {
  const menu = read("routes/_authenticated/index.tsx");
  const areas = read("components/alo/AloMobileShell.tsx");
  const tools = read("routes/_authenticated/tools.tsx");
  const areaData = read("lib/home-app-menus.ts");
  const appNavigation = read("components/TopNav.tsx");
  for (const route of [
    "/exercises",
    "/programs",
    "/calisthenics",
    "/run",
    "/health",
    "/ai",
    "/season",
    "/battle",
    "/battle-league",
    "/leaderboard",
    "/clubs",
    "/chat",
    "/profile",
  ]) {
    assert.ok(menu.includes(route) || areaData.includes(`to: "${route}"`), `missing ${route}`);
  }
  assert.match(menu, /to="\/areas"/);
  assert.match(areas, /HOME_OTHER_AREAS\.map/);
  assert.match(menu, /to="\/tools"/);
  assert.match(tools, /ALO_WORKSPACE_TOOLS/);
  assert.match(menu, /Überall suchen/);
  assert.match(appNavigation, /layout === "bottom" \|\| layout === "floating"/);
});
