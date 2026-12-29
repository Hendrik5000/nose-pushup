import { SHARED_IN_KEY, SHARED_IN_PATH, joinSharedIn } from "./shared-in";

const BODY_LIMIT = 256 * 1024;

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
  const length = Number(request.headers.get("content-length") ?? 0);
  const raw = length > BODY_LIMIT ? "" : await request.text();
  const form = new URLSearchParams(raw.length > BODY_LIMIT ? "" : raw);
  const shared = joinSharedIn(
    form.get("title") ?? "",
    form.get("text") ?? "",
    form.get("url") ?? "",
  );
  const keep = shared.text
    ? `sessionStorage.setItem(${inScript(SHARED_IN_KEY)},${inScript(JSON.stringify(shared))});`
    : "";
  return new Response(
    `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Alo</title><style>html{background:#000}</style><script>try{${keep}}catch(e){}location.replace(${inScript(SHARED_IN_PATH)})</script></html>`,
    {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
      },
    },
  );
}
