import { z } from "zod";
import { assertOwner, REPO } from "./mira-github.server";

const project = "https://github.com/" + REPO;
const commit = z.object({
  sha: z.string().regex(/^[a-f0-9]{40}$/),
  commit: z.object({ message: z.string(), committer: z.object({ date: z.string().datetime() }) }),
});
const issue = z.object({
  number: z.number().int().positive(),
  title: z.string().max(512),
  body: z.string().nullable(),
  user: z.object({ id: z.number().int().positive(), type: z.literal("Bot"), login: z.string() }),
  labels: z.array(z.object({ name: z.string() })),
  pull_request: z.undefined().optional(),
});

export function approvedUpdates(rows: unknown, ids: string, hosts: string) {
  const allowed = ids
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.length) return [];
  return z
    .array(z.unknown())
    .parse(rows)
    .flatMap((value) => {
      const parsed = issue.safeParse(value);
      if (!parsed.success) return [];
      const item = parsed.data;
      if (
        !allowed.includes(String(item.user.id)) ||
        !item.labels.some((l) => l.name === "alo-agent")
      )
        return [];
      const question = item.labels.some((l) => l.name === "question");
      let preview = "";
      const raw = item.body?.match(/^Preview: (https:\/\/\S+)$/m)?.[1];
      if (raw) {
        try {
          const url = new URL(raw);
          if (
            !url.username &&
            !url.password &&
            !url.port &&
            !url.search &&
            !url.hash &&
            hosts.split(",").some((h) => h.trim() === url.hostname)
          )
            preview = url.href;
        } catch {
          /* Ignore malformed links. */
        }
      }
      return [
        {
          number: item.number,
          author: item.user.login,
          title: item.title,
          question,
          preview,
          source: project + "/issues/" + item.number,
        },
      ];
    });
}

export async function projectSnapshot(userId: string, env = process.env, request = fetch) {
  assertOwner(userId, env);
  async function read(path: string) {
    const response = await request("https://api.github.com/repos/" + REPO + path, {
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(9000),
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error("GitHub unavailable");
    return response.json();
  }
  const head = commit.parse(await read("/commits/main"));
  const ids = env.ALO_APPROVED_AGENT_IDS?.trim();
  let updates: ReturnType<typeof approvedUpdates> = [];
  let feed = "Keine Agenten freigegeben.";
  if (ids) {
    try {
      updates = approvedUpdates(
        await read("/issues?state=open&labels=alo-agent&per_page=30&sort=updated"),
        ids,
        env.ALO_PREVIEW_HOSTS ?? "",
      );
      feed =
        "Offene Meldungen aus den letzten 30 aktualisierten GitHub-Einträgen mit dem Label alo-agent.";
    } catch {
      feed = "Meldungen konnten nicht abgerufen werden.";
    }
  }
  return {
    sha: head.sha,
    title: head.commit.message.split("\n")[0].slice(0, 160),
    date: head.commit.committer.date,
    source: project + "/commit/" + head.sha,
    feed,
    updates,
  };
}
