import { getRandomValues, digest, CryptoDigestAlgorithm } from "expo-crypto";

// Provide the WebCrypto operations required for Supabase PKCE on Hermes.
globalThis.crypto ??= {};
globalThis.crypto.getRandomValues ??= getRandomValues;
globalThis.crypto.subtle ??= {
  digest(algorithm, bytes) {
    if (algorithm !== "SHA-256") throw new Error("Unsupported digest");
    return digest(CryptoDigestAlgorithm.SHA256, bytes);
  },
};
