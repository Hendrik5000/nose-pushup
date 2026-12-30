export type Sheet = { file: File; page: number; turns: number; key: string };
export async function inspectPdf(file: File) {
  if (file.size > 25000000) throw Error("PDF größer als 25 MB.");
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }).catch(
    () => {
      throw Error(`„${file.name}“ ist kein lesbares PDF oder mit einem Passwort geschützt.`);
    },
  );
  if (!doc.getPageCount() || doc.getPageCount() > 300)
    throw Error("Bitte 1 bis 300 Seiten wählen.");
  return doc.getPageIndices().map((page) => ({ file, page, turns: 0, key: crypto.randomUUID() }));
}
export async function composePdf(sheets: Sheet[]) {
  if (!sheets.length || sheets.length > 300) throw Error("1 bis 300 Seiten wählen.");
  const { PDFDocument, degrees } = await import("pdf-lib");
  const target = await PDFDocument.create();
  const sources = new Map<File, import("pdf-lib").PDFDocument>();
  for (const { file, page, turns } of sheets) {
    if (!sources.has(file))
      sources.set(
        file,
        await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false }),
      );
    const [copy] = await target.copyPages(sources.get(file)!, [page]);
    copy.setRotation(degrees((copy.getRotation().angle + 90 * turns) % 360));
    target.addPage(copy);
  }
  return new Blob([new Uint8Array(await target.save())], { type: "application/pdf" });
}
export async function bitmap(file: File) {
  if (file.size > 20000000 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw Error("PNG, JPEG oder WebP bis 20 MB auswählen.");
  const img = await createImageBitmap(file);
  if (img.width * img.height > 40000000) {
    img.close();
    throw Error("Bild ist zu groß.");
  }
  return img;
}
export function canvasBlob(canvas: HTMLCanvasElement, type = "image/png") {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob?.type === type ? resolve(blob) : reject(Error("Format nicht unterstützt."))),
      type,
      0.92,
    ),
  );
}
export async function makeQr(text: string, canvas: HTMLCanvasElement) {
  if (!text.trim() || new TextEncoder().encode(text).length > 1200)
    throw Error("1 bis 1200 Bytes Text eingeben.");
  const { QRCodeWriter, BarcodeFormat, EncodeHintType } = await import("@zxing/library");
  const code = new QRCodeWriter().encode(
    text,
    BarcodeFormat.QR_CODE,
    512,
    512,
    new Map([[EncodeHintType.CHARACTER_SET, "UTF-8"]]),
  );
  const ctx = canvas.getContext("2d")!;
  canvas.width = canvas.height = 512;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = "black";
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) if (code.get(x, y)) ctx.fillRect(x, y, 1, 1);
}
export async function decodeImage(file: File) {
  const { RGBLuminanceSource, MultiFormatReader, BinaryBitmap, HybridBinarizer } =
    await import("@zxing/library");
  const img = await bitmap(file);
  try {
    const scale = Math.min(1, 2400 / Math.max(img.width, img.height));
    const c = document.createElement("canvas"),
      ctx = c.getContext("2d")!;
    const w = (c.width = Math.max(1, Math.round(img.width * scale))),
      h = (c.height = Math.max(1, Math.round(img.height * scale)));
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h).data,
      gray = new Uint8ClampedArray(w * h);
    for (let i = 0; i < gray.length; i++)
      gray[i] = (pixels[4 * i] + 2 * pixels[4 * i + 1] + pixels[4 * i + 2]) / 4;
    try {
      return new MultiFormatReader()
        .decode(
          new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(gray, w, h))),
          new Map(),
        )
        .getText();
    } catch {
      throw Error("Kein lesbarer QR- oder Barcode gefunden.");
    }
  } finally {
    img.close();
  }
}
