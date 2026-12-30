import type { Page } from "@playwright/test";
import { fromJSON, type SerovalJSON } from "seroval";

type Step = { text?: string; tool?: string; args?: object };
export type WorkRequest = { purpose: string; model: string; conversation: string };

/** Answers what Alo Code and Mira's agent send to a normal model of Mira, step by step. */
export async function answerWork(page: Page, steps: Step[]) {
  const requests: WorkRequest[] = [];
  let release = () => {};
  let gate: Promise<void> | null = null;
  await page.route("**/_serverFn/**", async (route) => {
    const body = route.request().postData();
    const sent = body && (fromJSON(JSON.parse(body) as SerovalJSON) as { data?: WorkRequest });
    if (!sent || !sent.data?.conversation) return route.fallback();
    const step = steps[requests.push(sent.data) - 1] ?? { text: "Fertig." };
    await gate;
    const completion = JSON.stringify({
      message: {
        role: "assistant",
        content: step.text ?? null,
        ...(step.tool && {
          tool_calls: [
            {
              id: `t${requests.length}`,
              type: "function",
              function: { name: step.tool, arguments: JSON.stringify(step.args ?? {}) },
            },
          ],
        }),
      },
      tokens: 10,
      cutOff: false,
    });
    await route.fulfill({ json: { result: { state: "answer", completion }, context: {} } });
  });
  return {
    requests,
    /** Lets the next answers wait until `go` is called. */
    hold: () => {
      gate = new Promise((resolve) => (release = resolve));
    },
    go: () => {
      gate = null;
      release();
    },
  };
}
