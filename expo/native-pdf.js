import { PDFDocument, degrees } from "pdf-lib";

export const PDF_SOURCE_LIMIT = 4 * 1024 * 1024;
export const PDF_TOTAL_LIMIT = 8 * 1024 * 1024;
export const PDF_OUTPUT_LIMIT = 6 * 1024 * 1024;
export const PDF_PAGE_LIMIT = 60;
const idValid = (id) =>
  typeof id === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
function bytesOf(base64, limit) {
  if (
    typeof base64 !== "string" ||
    !base64.length ||
    base64.length > Math.ceil(limit / 3) * 4 ||
    base64.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
  )
    throw Error("PDF-Datei ist ungültig oder zu groß.");
  const length =
    (base64.length / 4) * 3 - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
  if (length > limit || !base64.startsWith("JVBERi0")) throw Error("Keine lesbare PDF-Datei.");
  return length;
}
export function movePdfPage(pages, index, direction) {
  if (
    !Array.isArray(pages) ||
    !Number.isInteger(index) ||
    ![-1, 1].includes(direction) ||
    index < 0 ||
    index >= pages.length ||
    index + direction < 0 ||
    index + direction >= pages.length
  )
    return pages;
  const next = [...pages];
  [next[index], next[index + direction]] = [next[index + direction], next[index]];
  return next;
}
export function rotatePdfPage(pages, index) {
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) return pages;
  return pages.map((p, i) => (i === index ? { ...p, turns: (p.turns + 1) % 4 } : p));
}
export function removePdfPage(pages, index) {
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) return pages;
  return pages.filter((_, i) => i !== index);
}
export function createNativePdfWorkshop(bridge, token, current, id) {
  let closed = false,
    busy = false,
    armed = false,
    pages = [],
    sources = new Map(),
    total = 0;
  const live = () => !closed && current();
  const view = () => pages.map((p) => ({ ...p }));
  async function run(work) {
    if (!live() || !armed || busy) return null;
    busy = true;
    try {
      return await work();
    } finally {
      busy = false;
    }
  }
  async function close() {
    if (closed) return;
    closed = true;
    armed = false;
    pages = [];
    sources.clear();
    total = 0;
    try {
      await bridge?.disarmPdf(token);
    } catch {}
  }
  return {
    async arm() {
      if (!bridge || !idValid(token) || !live()) return false;
      const result = await bridge.armPdf(token);
      if (!live()) {
        try {
          await bridge.disarmPdf(token);
        } catch {}
        return false;
      }
      armed = result === true;
      return armed;
    },
    close,
    pages: view,
    get ready() {
      return live() && armed && !busy;
    },
    pick() {
      return run(async () => {
        const reply = await bridge.pickPdf(token);
        if (!live() || !reply) return null;
        const bytes = bytesOf(reply.base64, PDF_SOURCE_LIMIT);
        if (total + bytes > PDF_TOTAL_LIMIT) throw Error("Zusammen maximal 8 MB PDFs wählen.");
        if (
          typeof reply.name !== "string" ||
          !reply.name ||
          reply.name.length > 120 ||
          /[\x00-\x1f\x7f]/.test(reply.name)
        )
          throw Error("Dateiname nicht lesbar.");
        let doc;
        try {
          doc = await PDFDocument.load(reply.base64, {
            updateMetadata: false,
            throwOnInvalidObject: true,
          });
        } catch {
          throw Error("Keine lesbare PDF-Datei oder passwortgeschützt.");
        }
        if (!live()) return null;
        const count = doc.getPageCount();
        if (count < 1 || pages.length + count > PDF_PAGE_LIMIT)
          throw Error("Maximal 60 PDF-Seiten wählen.");
        const source = id();
        if (!idValid(source) || sources.has(source))
          throw Error("Datei konnte nicht zugeordnet werden.");
        const next = Array.from({ length: count }, (_, page) => ({
          source,
          page,
          turns: 0,
          name: reply.name,
          key: source + ":" + page,
        }));
        sources.set(source, { doc, bytes });
        total += bytes;
        pages = [...pages, ...next];
        return view();
      });
    },
    move(index, dir) {
      if (live() && armed && !busy) pages = movePdfPage(pages, index, dir);
      return view();
    },
    rotate(index) {
      if (live() && armed && !busy) pages = rotatePdfPage(pages, index);
      return view();
    },
    remove(index) {
      if (live() && armed && !busy) {
        pages = removePdfPage(pages, index);
        for (const [key, value] of sources)
          if (!pages.some((p) => p.source === key)) {
            sources.delete(key);
            total -= value.bytes;
          }
      }
      return view();
    },
    exportFile() {
      return run(async () => {
        if (!pages.length) throw Error("Mindestens eine PDF-Seite wählen.");
        const target = await PDFDocument.create();
        for (const row of pages) {
          if (!live()) return null;
          const source = sources.get(row.source)?.doc;
          if (!source) throw Error("PDF-Quelle nicht verfügbar.");
          const [copy] = await target.copyPages(source, [row.page]);
          copy.setRotation(
            degrees((((copy.getRotation().angle + 90 * row.turns) % 360) + 360) % 360),
          );
          target.addPage(copy);
        }
        if (!live()) return null;
        const output = await target.saveAsBase64({ useObjectStreams: false });
        bytesOf(output, PDF_OUTPUT_LIMIT);
        if (!live()) return null;
        const saved = await bridge.exportPdf(token, output);
        return live() && saved === true ? true : null;
      });
    },
  };
}
