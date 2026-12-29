import type { Entry } from "./studio";
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export function itineraryMarkup(entry: Entry, attachment?: string) {
  const safeFile =
    entry.file &&
    attachment &&
    /^data:(application\/pdf|text\/plain|image\/(png|jpeg|webp));base64,[A-Za-z0-9+/]+=*$/.test(
      attachment,
    );
  const lines = entry.text
    .split("\n")
    .map((line) =>
      /^\[[ xX]\]/.test(line)
        ? '<label><input type="checkbox" autocomplete="off" ' +
          (line[1] !== " " ? "checked" : "") +
          ">" +
          escape(line.slice(3)) +
          "</label>"
        : escape(line),
    )
    .join("<br>");
  return (
    '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>Reisemappe</title><style>body{background:black;color:white;font:18px/1.6 system-ui;max-width:42rem;margin:auto;padding:16px;overflow-wrap:anywhere}input{width:24px;height:24px}a{color:lightblue}</style><main><h1>' +
    escape(entry.title) +
    "</h1>" +
    lines +
    (safeFile
      ? '<p><a download="' +
        escape(entry.file!.name) +
        '" href="' +
        attachment +
        '">Datei speichern · ' +
        escape(entry.file!.name) +
        "</a></p>"
      : "") +
    "<p>Lokale Kopie · Haken gelten nur beim Öffnen dieser Datei.</p></main></html>"
  );
}
export async function offlineCopy(entry: Entry) {
  if (
    entry.file &&
    !["application/pdf", "text/plain", "image/png", "image/jpeg", "image/webp"].includes(
      entry.file.type,
    )
  )
    throw Error("Bitte Datei separat speichern.");
  const url = entry.file
    ? await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error("Datei nicht lesbar."));
        reader.readAsDataURL(entry.file!);
      })
    : undefined;
  return new Blob([itineraryMarkup(entry, url)], { type: "text/html;charset=utf-8" });
}
