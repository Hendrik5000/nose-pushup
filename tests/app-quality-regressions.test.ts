import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { safeNext } from "../src/lib/safe-next.ts";

const read = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("post-auth destinations stay same-origin and reject URL normalization bypasses", () => {
  assert.equal(safeNext("/training?day=today#history"), "/training?day=today#history");
  assert.equal(safeNext("/profile/../health"), "/health");
  assert.equal(safeNext("/a/..//attacker.example"), "/");
  assert.equal(safeNext("/%2e//attacker.example"), "/");
  assert.equal(safeNext("/%2e%2e//attacker.example"), "/");
  assert.equal(safeNext("//attacker.example/path"), "/");
  assert.equal(safeNext("https://attacker.example/path"), "/");
  assert.equal(safeNext(`/${String.fromCharCode(92)}attacker.example/path`), "/");
  assert.equal(safeNext("/profile\nhttps://attacker.example"), "/");
  assert.equal(safeNext(null), "/");
});

test("notification preferences are native keyboard-operable toggle buttons", () => {
  const source = read("components/NotificationSettings.tsx");
  assert.match(
    source,
    /<button\s+type="button"\s+onClick=\{\(\) => void toggleLocal\(\)\}\s+aria-pressed=\{enabled\}/,
  );
  assert.match(
    source,
    /<button\s+type="button"\s+onClick=\{\(\) => void togglePush\(\)\}\s+aria-pressed=\{pushEnabled\}\s+disabled=\{loading \|\| !canChangePush\(pushStatus\)\}/,
  );
  assert.match(
    source,
    /<button\s+type="button"\s+onClick=\{\(\) => void toggleTasks\(\)\}\s+aria-pressed=\{taskEnabled\}\s+disabled=\{!taskOwner \|\| !supported \|\| taskLoading\}/,
  );
  assert.doesNotMatch(source, /<div\s+onClick=/);
});

test("readable content remains selectable without making interactive controls selectable", () => {
  const styles = read("styles.css");
  const chat = read("components/chat/nexus-chat.css");
  const menu = read("components/chat/NexusMessageMenu.tsx");
  const bodyBlocks = [...styles.matchAll(/body\s*\{([^}]*)\}/g)].map((match) => match[1]);
  const bodyWithTypography = bodyBlocks.find((block) => block.includes("font-family:"));
  assert.ok(bodyWithTypography, "expected the app body style block");
  assert.doesNotMatch(bodyWithTypography, /user-select:\s*none/);
  assert.match(
    styles,
    /:where\(button,\s*\[role="button"\],\s*a,\s*summary\)\s*\{\s*user-select:\s*none;/,
  );
  // Holding a message opens its menu on touch, so only there the text is not selectable;
  // the same menu offers "Kopieren". With a mouse the text stays selectable.
  const bubbles = [...chat.matchAll(/\.nx-stack \{[^}]*user-select: none/g)];
  assert.equal(bubbles.length, 1);
  assert.match(
    chat,
    /@media \(hover: none\), \(pointer: coarse\) \{[\s\S]*?\.nx-stack \{[^}]*user-select: none/,
  );
  assert.match(menu, /Kopieren/);
});

test("Health history distinguishes loading, query errors, retry, and a true empty result", () => {
  const source = read("routes/_authenticated/health.tsx");
  // Loading until the first answer; a page opened again shows what it showed last meanwhile.
  assert.match(
    source,
    /const \[historyLoading, setHistoryLoading\] = useState\(\(\) => !recallPage\(memorySlot\)\)/,
  );
  assert.match(source, /const \{ data, error \} = await supabase/);
  assert.match(source, /if \(error\) throw error/);
  assert.match(source, /setHistoryError\("Der Verlauf konnte nicht geladen werden\."\)/);
  assert.match(source, /if \(loading\)\s*return \(\s*<LoadWaiting [^>]*onRetry=\{onRetry\}/);
  assert.match(source, /<LoadProblem [^>]*onRetry=\{onRetry\}/);
  const notes = read("components/alo/LoadProblem.tsx");
  assert.match(notes, /role="status"/);
  assert.match(notes, /role="alert"/);
  assert.match(notes, /Erneut versuchen/);
  assert.match(source, /historyLoading \|\| historyError \|\| entries\.length === 0/);
});

test("friend and sent-request load failures are recoverable, not empty-list states", () => {
  const source = read("components/FriendsPanel.tsx");
  assert.match(source, /setFriendsError\("Die Freundesliste konnte nicht geladen werden\."\)/);
  assert.match(source, /Einladungen konnten nicht geladen werden\./);
  assert.match(source, /friendsError \? \(/);
  assert.match(source, /sentError \? \(/);
  assert.match(source, /function RetryMessage\(/);
  assert.match(source, /role="alert"/);
  assert.match(source, /Erneut versuchen/);
});
