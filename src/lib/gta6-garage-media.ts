export const GARAGE_IMAGE_TYPES =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif";
export const GARAGE_PHOTO_LIMIT = 6;
const DB = "alo-gta6-garage-photos";
const STORE = "vehicles";
export type GaragePhoto = { id: string; image: Blob };

export const garagePhotoKey = (userId: string, vehicleId: string) =>
  JSON.stringify([userId, vehicleId]);

async function inPhotoDb<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, result: (value: T) => void) => void,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(new Error("Gerätespeicher für Garagenfotos ist nicht verfügbar."));
    req.onblocked = () =>
      reject(new Error("Bitte schließe andere Alo-Tabs und versuche es erneut."));
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let value: T;
      tx.oncomplete = () => resolve(value);
      tx.onabort = () =>
        reject(new Error("Die lokalen Garagenfotos konnten nicht geändert werden."));
      action(tx.objectStore(STORE), (next) => {
        value = next;
      });
    });
  } finally {
    db.close();
  }
}

export function readGaragePhotos(userId: string, vehicleId: string) {
  return inPhotoDb<GaragePhoto[]>("readonly", (store, result) => {
    const req = store.get(garagePhotoKey(userId, vehicleId));
    req.onsuccess = () => result((req.result as GaragePhoto[] | undefined) ?? []);
  });
}

function updatePhotos(
  userId: string,
  vehicleId: string,
  apply: (rows: GaragePhoto[]) => GaragePhoto[],
) {
  return inPhotoDb<GaragePhoto[]>("readwrite", (store, result) => {
    const key = garagePhotoKey(userId, vehicleId);
    const req = store.get(key);
    req.onsuccess = () => {
      const next = apply((req.result as GaragePhoto[] | undefined) ?? []);
      if (next.length) store.put(next, key);
      else store.delete(key);
      result(next);
    };
  });
}
export function addGaragePhoto(userId: string, vehicleId: string, photo: GaragePhoto) {
  return updatePhotos(userId, vehicleId, (rows) =>
    rows.length < GARAGE_PHOTO_LIMIT && !rows.some((row) => row.id === photo.id)
      ? [...rows, photo]
      : rows,
  );
}
export function removeGaragePhoto(userId: string, vehicleId: string, id: string) {
  return updatePhotos(userId, vehicleId, (rows) => rows.filter((row) => row.id !== id));
}
/** Reorder by stable photo identity without touching the image or another vehicle. */
export function reorderGaragePhotos(
  rows: GaragePhoto[],
  id: string,
  position: number,
): GaragePhoto[] {
  const from = rows.findIndex((row) => row.id === id);
  if (!Number.isInteger(position) || position < 0 || position >= rows.length || from < 0) {
    return rows;
  }
  if (from === position) return rows;
  const next = [...rows];
  const [photo] = next.splice(from, 1);
  next.splice(position, 0, photo);
  return next;
}

/** First position is the title image used by the shelf and the next poster. */
export function moveGaragePhoto(userId: string, vehicleId: string, id: string, position: number) {
  return updatePhotos(userId, vehicleId, (rows) => reorderGaragePhotos(rows, id, position));
}
export function clearGaragePhotos(userId: string, vehicleIds: string[]) {
  if (!vehicleIds.length) return Promise.resolve();
  return inPhotoDb<void>("readwrite", (store) => {
    for (const id of vehicleIds) store.delete(garagePhotoKey(userId, id));
  });
}

export function limitImageSize(width: number, height: number, maxEdge: number) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 64_000_000
  ) {
    throw new Error("Die Bildabmessungen sind zu groß oder ungültig.");
  }
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function localGarageJpeg(file: File, maxEdge = 1440): Promise<Blob> {
  const missingType = !file.type && /\.(?:jpe?g|png|webp|avif|heic|heif)$/i.test(file.name);
  if (!missingType && !GARAGE_IMAGE_TYPES.split(",").includes(file.type.toLowerCase())) {
    throw new Error("Wähle ein Foto, zum Beispiel JPG, PNG oder WebP.");
  }
  if (!file.size || file.size > 16 * 1024 * 1024)
    throw new Error("Das Foto darf höchstens 16 MB groß sein.");
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("Dieses Bild lässt sich nicht öffnen. Versuche JPG, PNG oder WebP.");
  });
  try {
    const size = limitImageSize(bitmap.width, bitmap.height, maxEdge);
    const canvas = document.createElement("canvas");
    Object.assign(canvas, size);
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Bildbearbeitung ist auf diesem Gerät nicht verfügbar.");
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Das Foto konnte nicht vorbereitet werden.")),
        "image/jpeg",
        0.85,
      ),
    );
  } finally {
    bitmap.close();
  }
}
