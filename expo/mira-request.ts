// Mirror src/lib/native-mira-transport.ts. Keep the latest complete pairs that fit.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  confirmNativeMiraResponse,
  NATIVE_MIRA_MODEL,
  NATIVE_MIRA_PROVIDER,
  type NativeMiraAccountScope,
  type NativeMiraReceipt,
} from "./mira-native-model";

type HistoryMessage = { role: string; content: string };

export function miraBody(expectedUserId: string, history: HistoryMessage[], content: string) {
  const messages = [{ role: "user", content }];
  let length = content.length;
  function encode() {
    const body = JSON.stringify({ expectedUserId, messages });
    const bytes = encodeURIComponent(body).replace(/%../g, "x").length;
    return bytes <= 32768 ? body : null;
  }
  let body = encode();
  if (!content.trim() || length > 6000 || !body) throw Error("Bitte kürze die Nachricht.");
  for (let i = history.length - 2; i >= 0 && messages.length < 15; i -= 2) {
    const a = history[i],
      b = history[i + 1];
    if (
      a.role !== "user" ||
      b.role !== "assistant" ||
      [a, b].some((m) => !m.content.trim() || m.content.length > 6000)
    )
      break;
    length += a.content.length + b.content.length;
    if (length > 12000) break;
    messages.unshift({ role: a.role, content: a.content }, { role: b.role, content: b.content });
    const candidate = encode();
    if (!candidate) break;
    body = candidate;
  }
  return body;
}
export async function askMira(
  db: SupabaseClient,
  uid: string,
  history: HistoryMessage[],
  content: string,
  signal: AbortSignal,
  post = fetch,
  receipt?: {
    account: NativeMiraAccountScope;
    onReceipt: (value: NativeMiraReceipt) => void;
  },
) {
  const ownerEpoch = receipt?.account.epoch;
  function assertCurrent() {
    if (
      signal.aborted ||
      (receipt &&
        (receipt.account.owner !== uid ||
          receipt.account.epoch !== ownerEpoch ||
          !receipt.account.current()))
    )
      throw Error("Bitte melde dich erneut an.");
  }
  assertCurrent();
  const body = miraBody(uid, history, content);
  const {
    data: { session },
  } = await db.auth.getSession();
  let current = session;
  for (let attempt = 0; attempt < 2; attempt++) {
    assertCurrent();
    if (current?.user.id !== uid) throw Error("Bitte melde dich erneut an.");
    const r = await post("https://alo-web.lovable.app/native/mira", {
      signal,
      method: "POST",
      headers: {
        Authorization: "Bearer " + current.access_token,
        "Content-Type": "application/json",
      },
      body,
    }).catch(() => {
      throw Error("Verbindung unterbrochen. Bitte versuche es erneut.");
    });
    assertCurrent();
    if (r.status === 401 && !attempt && !signal.aborted) {
      const latest = (await db.auth.getSession()).data.session;
      assertCurrent();
      if (latest?.user.id !== uid) throw Error("Bitte melde dich erneut an.");
      current =
        latest.access_token === current.access_token
          ? (await db.auth.refreshSession()).data.session
          : latest;
      continue;
    }
    if (!r.ok)
      throw Error(
        r.status === 429
          ? "Bitte kurz warten."
          : r.status === 503
            ? "Mira nicht verfügbar. Schlüssel und Kontingent prüfen."
            : r.status === 401 || r.status === 403
              ? "Bitte melde dich erneut an."
              : "Mira konnte die Nachricht nicht verarbeiten.",
      );
    const response = await r.json();
    assertCurrent();
    if (
      response?.provider !== NATIVE_MIRA_PROVIDER ||
      response.model !== NATIVE_MIRA_MODEL
    )
      throw Error("Antwortmodell konnte nicht bestätigt werden.");
    if (typeof response.reply !== "string" || !response.reply.trim())
      throw Error("Keine Antwort erhalten.");
    if (receipt) {
      const confirmed = confirmNativeMiraResponse(receipt.account, response);
      if (!confirmed) throw Error("Antwortmodell konnte nicht bestätigt werden.");
      assertCurrent();
      receipt.onReceipt(confirmed);
    }
    return response.reply as string;
  }
  throw Error("Bitte melde dich erneut an.");
}
