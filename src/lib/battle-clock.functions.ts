import { createServerFn } from "@tanstack/react-start";

/** Only the time, so that both players count from the same clock. */
export const readServerTime = createServerFn({ method: "GET" }).handler(async () => Date.now());
