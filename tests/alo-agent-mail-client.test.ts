import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exchangeAgentMail } from "../scripts/alo-agent-mail";
import { agentMail, ownerMail } from "../src/lib/studio-mail.server";

test("Jarvis sends to the real mail handler and reads only the approved reply", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "alo-agent-client-"));
  const old = { ...process.env };
  t.after(() => {
    process.env = old;
    rmSync(dir, { recursive: true, force: true });
  });
  const owner = "11111111-1111-4111-8111-111111111111";
  const token = randomBytes(32).toString("base64url");
  const task = "alo-design";
  const delivery = "frage-01";
  Object.assign(process.env, {
    MIRA_GITHUB_ALLOWED_USER_ID: owner,
    ALO_MAIL_DB: join(dir, "mail.sqlite"),
    ALO_MAIL_GRANTS: JSON.stringify([
      { task, agent: "jarvis", digest: createHash("sha256").update(token).digest("hex") },
    ]),
  });
  const transport: typeof fetch = async (input, init) => {
    assert.equal(input, "https://alo-web.lovable.app/api/studio/mail");
    assert.equal(init?.redirect, "manual");
    assert.equal(init?.credentials, "omit");
    return agentMail(new Request(input, init));
  };
  const msg = {
    token,
    task,
    delivery,
    kind: "question" as const,
    text: "Auch bei 320 Pixeln prüfen?",
  };
  const poll = { token, task, delivery, kind: "poll" as const };

  assert.deepEqual(await exchangeAgentMail(msg, transport), { accepted: true });
  assert.deepEqual(await exchangeAgentMail(msg, transport), { accepted: true });
  assert.deepEqual(await exchangeAgentMail(poll, transport), { reply: null });
  const rows = await ownerMail(owner, null);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].agent, "jarvis");
  assert.equal(rows[0].body, msg.text);
  await ownerMail(owner, { id: rows[0].id, approved: true, reply: "Ja, bitte." });
  assert.deepEqual(await exchangeAgentMail(poll, transport), { reply: "Ja, bitte." });
  await assert.rejects(
    exchangeAgentMail({ ...poll, task: "nicht-freigegeben" }, transport),
    /HTTP 403/,
  );
});

test("rejects redirects, unexpected responses and invalid input without disclosing error bodies", async () => {
  const poll = {
    token: "A".repeat(43),
    task: "alo-design",
    delivery: "frage-01",
    kind: "poll" as const,
  };
  await assert.rejects(
    exchangeAgentMail(
      poll,
      async () =>
        new Response("private response", {
          status: 302,
          headers: { location: "https://example.test/" },
        }),
    ),
    (error: Error) => error.message.includes("302") && !error.message.includes("private response"),
  );
  await assert.rejects(
    exchangeAgentMail(poll, async () => Response.json({ reply: "hi\u0000there" })),
  );
  await assert.rejects(exchangeAgentMail(poll, async () => new Response("<html>Alo</html>")));
  await assert.rejects(
    exchangeAgentMail({ ...poll, delivery: "../x" }, () => assert.fail("made a request")),
  );
  await assert.rejects(
    exchangeAgentMail({ ...poll, preview: "https://example.test" }, () =>
      assert.fail("made a request"),
    ),
  );
});
