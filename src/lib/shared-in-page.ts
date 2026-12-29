import { SHARED_IN_KEY, SHARED_IN_PATH, joinSharedIn } from "./shared-in";

const BODY_LIMIT = 256 * 1024;

/** Never buffer more than the agreed size, even if the request has no Content-Length. */
async function boundedBody(request: Request): Promise<string | null> {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > BODY_LIMIT) {
    await request.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!request.body) return "";
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > BODY_LIMIT) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

const inScript = (value: unknown) =>
  JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/**
 * The phone's share sheet posts a form. The text goes straight into the window's own storage, so it
 * never stands in an address, a log or the history. Nothing is saved or sent here.
 */
export async function receiveSharedIn(request: Request): Promise<Response> {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/x-www-form-urlencoded"
  )
    return new Response("Nur Text und Links können geteilt werden.", {
      status: 415,
      headers: { "cache-control": "no-store" },
    });
  const raw = await boundedBody(request);
  if (raw === null)
    return new Response("Geteilter Inhalt ist zu groß.", {
      status: 413,
      headers: { "cache-control": "no-store" },
    });
  const form = new URLSearchParams(raw);
  const shared = joinSharedIn(
    form.get("title") ?? "",
    form.get("text") ?? "",
    form.get("url") ?? "",
  );
  const keep = shared.text
    ? `sessionStorage.setItem(${inScript(SHARED_IN_KEY)},${inScript(JSON.stringify(shared))});`
    : `sessionStorage.removeItem(${inScript(SHARED_IN_KEY)});`;
  return new Response(
    `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Alo</title><style>html{background:#000}</style><script>try{${keep}}catch(e){}location.replace(${inScript(SHARED_IN_PATH)})</script></html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
      },
    },
  );
}
