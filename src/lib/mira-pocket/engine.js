// Adapted for Alo from vlapky/pocket-tts-js (MIT). See LICENSE-MIT.txt.
// Fixed German Pocket TTS model and licensed Alba voice only; no voice cloning or remote code.
// Changes: local runtime, pinned input assets, restricted voice state, bounded playback, cancellation.
import { SentencePieceTokenizer } from "./tokenizer.js";
import { makeCacheDynamic, dynamicCacheRules } from "./onnx-patch.ts";
import { cacheCapacityFor, resizeCacheData, withAxis } from "./cache.ts";

const CHUNK_GAP_SEC = 0.25;
const MAX_FRAMES = 375;
const LSD_STEPS = 1;
const TEMPERATURE = 0.7;
const EOS_THRESHOLD = -4.0;

// Only the six caches and offsets of the exact verified safe-tensors file are consumed.
function albaState(ort, bundle, bytes, cacheSlots) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = Number(view.getBigUint64(0, true));
  if (headerSize !== 1216 || bytes.byteLength !== 6194424) throw new Error("Invalid voice");
  const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + headerSize)));
  const base = 8 + headerSize;
  const state = {};
  for (const entry of bundle.flow_lm_state_manifest) {
    if (entry.key === "current_end") {
      state[entry.input_name] = new ort.Tensor("float32", new Float32Array(0), [0]);
    } else if (entry.key === "step") {
      const row = header[entry.module + "/offset"];
      if (
        row?.dtype !== "I64" ||
        row.shape.join() !== "1" ||
        row.data_offsets[1] - row.data_offsets[0] !== 8
      )
        throw new Error("Invalid voice position");
      const step = view.getBigInt64(base + row.data_offsets[0], true);
      if (step !== 126n) throw new Error("Invalid voice position");
      state[entry.input_name] = new ort.Tensor("int64", BigInt64Array.of(step), [1]);
    } else if (entry.key === "cache") {
      const row = header[entry.module + "/cache"];
      if (
        row?.dtype !== "F32" ||
        row.shape.join() !== "2,1,126,16,64" ||
        row.data_offsets[1] - row.data_offsets[0] !== 1032192
      )
        throw new Error("Invalid voice cache");
      const src = new Float32Array(
        bytes.buffer.slice(
          bytes.byteOffset + base + row.data_offsets[0],
          bytes.byteOffset + base + row.data_offsets[1],
        ),
      );
      const dst = new Float32Array(2 * cacheSlots * 16 * 64).fill(NaN);
      const n = 126 * 16 * 64;
      dst.set(src.subarray(0, n), 0);
      dst.set(src.subarray(n), cacheSlots * 16 * 64);
      state[entry.input_name] = new ort.Tensor(
        "float32",
        dst,
        withAxis(entry.shape, 2, cacheSlots),
      );
    } else throw new Error("Invalid voice manifest");
  }
  return state;
}

export async function createPocketEngine(
  ort,
  bundleMetadata,
  tokenizerBytes,
  modelBytes,
  voiceBytes,
  { dynamic = true, random = Math.random } = {},
) {
  const sampleRate = Number(bundleMetadata.sample_rate);
  const samplesPerFrame = Number(bundleMetadata.samples_per_frame);
  const latentDim = Number(bundleMetadata.latent_dim);
  const conditioningDim = Number(bundleMetadata.conditioning_dim);
  const maxTokenPerChunk = Number(bundleMetadata.max_token_per_chunk || 50);
  if (
    sampleRate !== 24000 ||
    samplesPerFrame !== 1920 ||
    latentDim !== 32 ||
    conditioningDim !== 1024
  )
    throw new Error("Unexpected Pocket TTS model");
  const tokenizer = SentencePieceTokenizer.fromBytes(tokenizerBytes);
  const opts = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
  const sessions = [];
  const mimiPassthrough = new Set();
  const open = async (name) => {
    let bytes = await modelBytes(name);
    if (dynamic && (name === "flow_lm_main_int4.onnx" || name === "mimi_decoder_int8.onnx")) {
      const stem = name.startsWith("flow") ? "flow_lm_main" : "mimi_decoder";
      const result = makeCacheDynamic(bytes, dynamicCacheRules(stem, bundleMetadata));
      bytes = result.bytes;
      if (stem === "flow_lm_main" && result.changed.length !== 6)
        throw new Error("Unexpected cache patch");
      if (stem === "mimi_decoder") for (const key of result.changed) mimiPassthrough.add(key);
    }
    const session = await ort.InferenceSession.create(bytes, opts);
    sessions.push(session);
    return session;
  };
  const textConditionerSession = await open("text_conditioner.onnx");
  const flowLmMainSession = await open("flow_lm_main_int4.onnx");
  const flowLmFlowSession = await open("flow_lm_flow_int8.onnx");
  const mimiDecoderSession = await open("mimi_decoder_int8.onnx");
  const voiceState = albaState(
    ort,
    bundleMetadata,
    voiceBytes,
    dynamic ? cacheCapacityFor(126) : 1000,
  );
  const flowCaches = bundleMetadata.flow_lm_state_manifest
    .filter((e) => e.key === "cache")
    .map((e) => e.input_name);
  const flowStep = bundleMetadata.flow_lm_state_manifest.find((e) => e.key === "step").input_name;
  const ensureCapacity = (state, incoming) => {
    if (!dynamic) return state;
    const used = Number(state[flowStep].data[0]);
    const needed = used + incoming;
    if (needed > 1000) throw new Error("Pocket TTS context limit");
    if (needed <= state[flowCaches[0]].dims[2]) return state;
    const copy = { ...state };
    const slots = cacheCapacityFor(needed);
    for (const key of flowCaches) {
      const tensor = state[key];
      copy[key] = new ort.Tensor(
        "float32",
        resizeCacheData(tensor.data, tensor.dims, 2, used, slots),
        withAxis(tensor.dims, 2, slots),
      );
    }
    return copy;
  };
  let busy = false;
  let stTensors = [];

  function makeFilledArray(shape, dtype, fill) {
    const size = shape.reduce((a, b) => a * b, 1);
    if (dtype === "int64") return new BigInt64Array(size);
    if (dtype === "bool") return new Uint8Array(size);
    const data = new Float32Array(size);
    if (fill === "nan") data.fill(NaN);
    else if (fill === "ones") data.fill(1);
    return data;
  }

  function createTensor(dtype, data, dims) {
    return new ort.Tensor(dtype, data, dims);
  }

  function initStateFromManifest(manifest) {
    const state = {};
    for (const entry of manifest) {
      const shape = mimiPassthrough.has(entry.input_name)
        ? withAxis(entry.shape, 3, 0)
        : entry.shape;
      state[entry.input_name] = createTensor(
        entry.dtype,
        makeFilledArray(shape, entry.dtype, entry.fill),
        shape,
      );
    }
    return state;
  }

  function updateStateFromManifestOutputs(state, result, manifest) {
    for (const entry of manifest) {
      state[entry.input_name] = result[entry.output_name];
    }
  }

  function prepareTextPrompt(text) {
    let prompt = text.trim();
    if (!prompt) return { text: "", framesAfterEos: 1 };
    prompt = prompt.replace(/\r/g, " ").replace(/\n/g, " ").replace(/\s+/g, " ");
    if (bundleMetadata.remove_semicolons) prompt = prompt.replace(/;/g, ",");

    const wordCount = prompt.split(/\s+/).filter(Boolean).length;
    let framesAfterEos = wordCount <= 4 ? 3 : 1;
    if (bundleMetadata.model_recommended_frames_after_eos != null) {
      framesAfterEos = Number(bundleMetadata.model_recommended_frames_after_eos);
    }
    if (prompt && !/[A-ZÀ-Þ]/.test(prompt[0])) prompt = prompt[0].toUpperCase() + prompt.slice(1);
    if (prompt && /[0-9A-Za-zÀ-ÿ]/.test(prompt[prompt.length - 1])) prompt += ".";
    if (bundleMetadata.pad_with_spaces_for_short_inputs && wordCount < 5)
      prompt = "        " + prompt;
    return { text: prompt, framesAfterEos };
  }

  const SENTENCE_SPLIT_RE = /[^.!?]+[.!?]+|[^.!?]+$/g;

  function splitTextIntoSentences(text) {
    const matches = text.match(SENTENCE_SPLIT_RE);
    if (!matches) return [];
    return matches.map((s) => s.trim()).filter(Boolean);
  }

  function splitTokenIdsIntoChunks(tokenIds, maxTokens) {
    const chunks = [];
    for (let i = 0; i < tokenIds.length; i += maxTokens) {
      const chunkText = tokenizer.decodeIds(tokenIds.slice(i, i + maxTokens)).trim();
      if (chunkText) chunks.push(chunkText);
    }
    return chunks;
  }

  function splitIntoBestSentences(text) {
    const prepared = prepareTextPrompt(text);
    if (!prepared.text) return { chunks: [], framesAfterEos: prepared.framesAfterEos };

    const sentences = splitTextIntoSentences(prepared.text);
    if (!sentences.length)
      return { chunks: [prepared.text], framesAfterEos: prepared.framesAfterEos };

    const chunks = [];
    let currentChunk = "";
    for (const sentenceText of sentences) {
      const sentenceTokenIds = tokenizer.encodeIds(sentenceText);
      if (sentenceTokenIds.length > maxTokenPerChunk) {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = "";
        }
        for (const splitChunk of splitTokenIdsIntoChunks(sentenceTokenIds, maxTokenPerChunk)) {
          if (splitChunk) chunks.push(splitChunk.trim());
        }
        continue;
      }
      if (!currentChunk) {
        currentChunk = sentenceText;
        continue;
      }
      const combined = `${currentChunk} ${sentenceText}`;
      if (tokenizer.encodeIds(combined).length > maxTokenPerChunk) {
        chunks.push(currentChunk.trim());
        currentChunk = sentenceText;
      } else {
        currentChunk = combined;
      }
    }
    if (currentChunk) chunks.push(currentChunk.trim());
    return { chunks, framesAfterEos: prepared.framesAfterEos };
  }

  function precomputeFlowBuffers() {
    stTensors = [];
    const dt = 1.0 / LSD_STEPS;
    for (let step = 0; step < LSD_STEPS; step++) {
      const s = step / LSD_STEPS;
      const t = s + dt;
      stTensors.push({
        s: createTensor("float32", new Float32Array([s]), [1, 1]),
        t: createTensor("float32", new Float32Array([t]), [1, 1]),
      });
    }
  }

  precomputeFlowBuffers();
  function cloneState(state) {
    return { ...state };
  }

  async function generate(text, onChunk, isCurrent) {
    if (typeof text !== "string" || text.length > 2000) throw new Error("Text limit");
    if (busy) throw new Error("Pocket TTS is busy");
    busy = true;
    try {
      const { chunks, framesAfterEos } = splitIntoBestSentences(text);
      if (!chunks.length) throw new Error("No text to generate.");

      const baseFlowState = voiceState;
      let mimiState = initStateFromManifest(bundleMetadata.mimi_state_manifest);
      const emptySeq = createTensor("float32", new Float32Array(0), [1, 0, latentDim]);
      const emptyTextEmb = createTensor("float32", new Float32Array(0), [1, 0, conditioningDim]);
      let flowLmState = cloneState(baseFlowState);

      const firstChunkFrames = 3;
      const normalChunkFrames = 12;
      let isFirstAudioChunk = true;
      let totalFlowLmTime = 0;
      let totalDecodeTime = 0;
      let totalFrames = 0;

      for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
        if (!isCurrent()) break;
        // Each text chunk runs from the clean voice-conditioned state.
        flowLmState = cloneState(baseFlowState);
        mimiState = initStateFromManifest(bundleMetadata.mimi_state_manifest);

        const chunkText = chunks[chunkIdx];
        const tokenIds = tokenizer.encodeIds(chunkText);
        const textInput = createTensor(
          "int64",
          BigInt64Array.from(tokenIds.map((t) => BigInt(t))),
          [1, tokenIds.length],
        );

        let textEmb = (await textConditionerSession.run({ token_ids: textInput }))[
          textConditionerSession.outputNames[0]
        ];
        if (textEmb.dims.length === 2) {
          textEmb = createTensor("float32", new Float32Array(textEmb.data), [
            1,
            textEmb.dims[0],
            textEmb.dims[1],
          ]);
        }

        flowLmState = ensureCapacity(flowLmState, textEmb.dims[1]);
        const condResult = await flowLmMainSession.run({
          sequence: emptySeq,
          text_embeddings: textEmb,
          ...flowLmState,
        });
        updateStateFromManifestOutputs(
          flowLmState,
          condResult,
          bundleMetadata.flow_lm_state_manifest,
        );

        const chunkLatents = [];
        let chunkDecodedFrames = 0;
        let currentLatent = createTensor("float32", new Float32Array(latentDim).fill(NaN), [
          1,
          1,
          latentDim,
        ]);
        let eosStep = null;
        let chunkEnded = false;
        let chunkGenTimeMs = 0;

        for (let step = 0; step < MAX_FRAMES; step++) {
          if (!isCurrent()) break;
          if (step > 0 && step % 4 === 0) await new Promise((r) => setTimeout(r, 0));

          const stepStart = performance.now();
          flowLmState = ensureCapacity(flowLmState, 1);
          const arResult = await flowLmMainSession.run({
            sequence: currentLatent,
            text_embeddings: emptyTextEmb,
            ...flowLmState,
          });
          const stepElapsed = performance.now() - stepStart;
          chunkGenTimeMs += stepElapsed;
          totalFlowLmTime += stepElapsed;

          const conditioning = arResult.conditioning;
          const eosLogit = arResult.eos_logit.data[0];
          if (eosLogit > EOS_THRESHOLD && eosStep == null) eosStep = step;
          const shouldStop = eosStep != null && step >= eosStep + framesAfterEos;

          const std = Math.sqrt(TEMPERATURE);
          const latentData = new Float32Array(latentDim);
          for (let i = 0; i < latentDim; i++) {
            let u = 0;
            let v = 0;
            while (u === 0) u = random();
            while (v === 0) v = random();
            latentData[i] = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v) * std;
          }

          const dt = 1.0 / LSD_STEPS;
          for (let lsdIndex = 0; lsdIndex < LSD_STEPS; lsdIndex++) {
            const flowResult = await flowLmFlowSession.run({
              c: conditioning,
              s: stTensors[lsdIndex].s,
              t: stTensors[lsdIndex].t,
              x: createTensor("float32", latentData, [1, latentDim]),
            });
            const flowDir = flowResult.flow_dir.data;
            for (let i = 0; i < latentDim; i++) latentData[i] += flowDir[i] * dt;
          }

          chunkLatents.push(new Float32Array(latentData));
          totalFrames++;
          currentLatent = createTensor("float32", latentData, [1, 1, latentDim]);
          updateStateFromManifestOutputs(
            flowLmState,
            arResult,
            bundleMetadata.flow_lm_state_manifest,
          );

          const pending = chunkLatents.length - chunkDecodedFrames;
          let decodeSize = 0;
          if (shouldStop) decodeSize = pending;
          else if (isFirstAudioChunk && pending >= firstChunkFrames) decodeSize = firstChunkFrames;
          else if (pending >= normalChunkFrames) decodeSize = normalChunkFrames;

          if (decodeSize > 0) {
            const decodeLatents = new Float32Array(decodeSize * latentDim);
            for (let frame = 0; frame < decodeSize; frame++) {
              decodeLatents.set(chunkLatents[chunkDecodedFrames + frame], frame * latentDim);
            }
            const decoderStart = performance.now();
            const decodeResult = await mimiDecoderSession.run({
              latent: createTensor("float32", decodeLatents, [1, decodeSize, latentDim]),
              ...mimiState,
            });
            const decoderElapsed = performance.now() - decoderStart;
            chunkGenTimeMs += decoderElapsed;
            totalDecodeTime += decoderElapsed;

            for (const entry of bundleMetadata.mimi_state_manifest) {
              mimiState[entry.input_name] = decodeResult[entry.output_name];
            }
            chunkDecodedFrames += decodeSize;

            const audioFloat32 = new Float32Array(
              decodeResult[mimiDecoderSession.outputNames[0]].data,
            );
            if (isCurrent()) onChunk(audioFloat32);
            isFirstAudioChunk = false;
            chunkGenTimeMs = 0;
          }

          if (shouldStop) {
            chunkEnded = true;
            break;
          }
        }

        if (!chunkEnded && isCurrent()) throw new Error("Pocket TTS output limit");
        if (chunkEnded && isCurrent() && chunkIdx < chunks.length - 1) {
          const gapSamples = Math.max(1, Math.floor(CHUNK_GAP_SEC * sampleRate));
          const silence = new Float32Array(gapSamples);
          if (isCurrent()) onChunk(silence);
        }
      }

      const audioSeconds = (totalFrames * samplesPerFrame) / sampleRate;
      const genTime = (totalFlowLmTime + totalDecodeTime) / 1000;
      const rtfx = genTime > 0 ? audioSeconds / genTime : 0;
      return { rtfx, genTime, audioDuration: audioSeconds, stopped: !isCurrent() };
    } finally {
      busy = false;
    }
  }

  return {
    generate,
    sampleRate,
    dispose: async () => {
      for (const session of sessions) await session.release();
    },
  };
}
