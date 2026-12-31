// Model assets are immutable public files; ONLY these URLs and bytes may be loaded.
// Pocket TTS by Kyutai (CC BY 4.0); German int4 export by Prasad Vittaldev (CC BY 4.0).
import * as ort from "onnxruntime-web/wasm";
import { createPocketEngine } from "./engine.js";

const ROOT =
  "https://huggingface.co/prasadvittaldev/pocket-tts-german-onnx-int4/resolve/e11ec07c1c59d60c204bf4eeef5e4ff829d9ac70/";
const CACHE = "alo-pocket-de-e11ec07-v1";
const ASSETS = {
  "bundle.json": [24362, "7f032e4df0db3a02e24871dfa496e2b7ffa095dd98640bfcf12c04b8671ac60e"],
  "voices/alba.safetensors": [
    6194424,
    "b5a1933388634f63f0f709d3139f64d3c78281160d4a3bf6ea3bd1abc3ba94b6",
  ],
  "flow_lm_flow_int8.onnx": [
    9962530,
    "2b0eb8381c49672ac1050c50221db02033b5dc6c346ab45c67bd05344257f06c",
  ],
  "flow_lm_main_int4.onnx": [
    40802614,
    "9e8c80faa329f73c998a26a965006834e5e0a7e0d42711d470ac9f286847a0d3",
  ],
  "mimi_decoder_int8.onnx": [
    22684077,
    "3fe868810d66fa0c26bb3ae0d5ee65cae83028c0fe83398bcf3d96478f68083b",
  ],
  "text_conditioner.onnx": [
    16388344,
    "0d9c2b8a17e8c1cfdfc1b9038a3f463aa057f9adee1e1d49d993924044ae1cf0",
  ],
  "tokenizer.model": [59837, "389079b9c67cd17ff1c565d53bc695df390b4ca8abf2300947e659585edd9d2a"],
};
const total = Object.values(ASSETS).reduce((sum, item) => sum + item[0], 0);
let loaded = 0;
let engine;
let generation = 0;
let initStarted = false;

ort.env.wasm.numThreads = self.crossOriginIsolated
  ? Math.min(4, navigator.hardwareConcurrency || 1)
  : 1;
// Bundle JS and WebAssembly from our locked npm dependency, never import runtime code from a CDN.
ort.env.wasm.wasmPaths = {
  wasm: new URL(
    "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
    import.meta.url,
  ).href,
};
const progress = (value) => self.postMessage({ type: "progress", loaded: value, total });

async function readVerified(response, size, hash) {
  if (!response.ok || !response.body) throw new Error("Model unavailable");
  const reader = response.body.getReader();
  const bytes = new Uint8Array(size);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.byteLength > size) throw new Error("Model size mismatch");
      bytes.set(value, offset);
      offset += value.byteLength;
      progress(loaded + offset);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (offset !== size) throw new Error("Model size mismatch");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, (v) => v.toString(16).padStart(2, "0")).join("") !== hash)
    throw new Error("Model checksum mismatch");
  return bytes;
}

async function asset(name) {
  if (!Object.hasOwn(ASSETS, name)) throw new Error("Unknown model asset");
  const [size, hash] = ASSETS[name];
  const url = ROOT + name;
  const cache = typeof caches === "undefined" ? null : await caches.open(CACHE).catch(() => null);
  const old = await cache?.match(url);
  if (old) {
    try {
      const data = await readVerified(old, size, hash);
      loaded += size;
      return data;
    } catch {
      await cache.delete(url).catch(() => {});
    }
  }
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer" });
  const data = await readVerified(response, size, hash);
  if (cache) await cache.put(url, new Response(data)).catch(() => {});
  loaded += size;
  return data;
}

self.onmessage = async ({ data }) => {
  if (data?.type === "init" && !initStarted) {
    initStarted = true;
    try {
      const bundle = JSON.parse(new TextDecoder().decode(await asset("bundle.json")));
      const tokenizer = await asset("tokenizer.model");
      const voice = await asset("voices/alba.safetensors");
      engine = await createPocketEngine(ort, bundle, tokenizer, asset, voice);
      const start = performance.now();
      let samples = 0;
      let firstMs = 0;
      await engine.generate(
        "Hallo Mira.",
        (audio) => {
          if (audio.some((v) => !Number.isFinite(v))) throw new Error("Invalid speech");
          if (!samples) firstMs = performance.now() - start;
          samples += audio.length;
        },
        () => true,
      );
      const rtf = samples ? (performance.now() - start) / 1000 / (samples / 24000) : Infinity;
      self.postMessage({ type: "ready", rtf, firstMs });
    } catch {
      self.postMessage({ type: "init-error" });
    }
    return;
  }
  if (
    data?.type !== "generate" ||
    !engine ||
    generation !== 0 ||
    !Number.isSafeInteger(data.id) ||
    typeof data.text !== "string" ||
    data.text.length > 2000
  )
    return;
  const id = data.id;
  generation = id;
  try {
    const metrics = await engine.generate(
      data.text,
      (audio) => {
        if (generation === id) self.postMessage({ type: "audio", id, audio }, [audio.buffer]);
      },
      () => generation === id,
    );
    self.postMessage({ type: "complete", id, ok: !metrics.stopped });
  } catch {
    self.postMessage({ type: "complete", id, ok: false });
  } finally {
    if (generation === id) generation = 0;
  }
};
