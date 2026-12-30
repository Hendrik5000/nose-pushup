import type { MarketplaceAuthoredManifest } from "./marketplace-authoring";

const escapeText = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Export only authored copy. Never embed runtime state, actions or model-generated HTML.
export function studioPage({
  name,
  description,
  blocks,
}: Pick<MarketplaceAuthoredManifest, "name" | "description" | "blocks">) {
  const body = blocks
    .map((block) => {
      switch (block.type) {
        case "heading":
          return `<h2>${escapeText(block.text)}</h2>`;
        case "paragraph":
          return `<p>${escapeText(block.text)}</p>`;
        case "divider":
          return "<hr>";
        case "stats":
          return block.items
            .map((i) => `<p><b>${escapeText(i.label)}</b> · ${escapeText(i.value)}</p>`)
            .join("");
        case "list":
          return "<ul>" + block.items.map((i) => `<li>${escapeText(i)}</li>`).join("") + "</ul>";
        default:
          return "";
      }
    })
    .join("\n");
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeText(name)}</title><style>html{color-scheme:light dark}body{max-width:65ch;margin:auto;padding:6vw;font:1.15rem/1.6 system-ui}h1{font-size:clamp(1.6rem,6vw,3rem);line-height:1.15}h2{border-top:1px solid;padding-top:1em}p{white-space:pre-line}</style><main><h1>${escapeText(name)}</h1><p>${escapeText(description)}</p>${body}</main></html>`;
}
export function downloadSite(manifest: MarketplaceAuthoredManifest) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([studioPage(manifest)], { type: "text/html;charset=utf-8" }),
  );
  link.download = "mira-studio.html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
