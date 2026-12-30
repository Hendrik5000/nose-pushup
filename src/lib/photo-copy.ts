/** A small copy of a photo. Drawing it anew also drops where and when it was taken. */
export async function photoCopy(file: File, side = 640, limit = 400_000): Promise<string> {
  if (!file.size || file.size > 20_000_000) throw new Error("Dieses Bild ist zu groß.");
  const picture = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, side / Math.max(picture.width, picture.height));
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Bild nicht lesbar.");
    // JPEG has no transparency; without this a cut-out would turn black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.78, 0.6, 0.4]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= limit) return data;
    }
    throw new Error("Dieses Bild ist zu groß.");
  } finally {
    picture.close();
  }
}
