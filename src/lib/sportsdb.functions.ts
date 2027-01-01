import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { sportsDbRequest } from "./sportsdb-policy";
import { readSportsDb } from "./sportsdb.server";

const requestSchema = z.object({ path: z.string().min(1).max(200) }).strict();

export const fetchSportsDbPublic = createServerFn({ method: "POST" })
  .validator((value) => requestSchema.parse(value))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    setResponseHeader("X-Content-Type-Options", "nosniff");
    const request = sportsDbRequest(data.path);
    return request ? readSportsDb(request.path) : null;
  });
