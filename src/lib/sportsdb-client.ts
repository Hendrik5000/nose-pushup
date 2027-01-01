import { sportsDbRequest } from "./sportsdb-policy";

type Transport = (path: string, signal?: AbortSignal) => Promise<unknown>;
const fromAlo: Transport = async (path, signal) => {
  const { fetchSportsDbPublic } = await import("./sportsdb.functions");
  return fetchSportsDbPublic({ data: { path }, signal });
};
let transport: Transport = fromAlo;

/** Isolated tests replace only the same-origin boundary, never the source policy. */
export function setSportsDbTransportForTests(replacement?: Transport) {
  transport = replacement ?? fromAlo;
}

/** Never fall back to a cross-origin TheSportsDB request in the browser. */
export function fetchSportsDbJson(path: string, signal?: AbortSignal): Promise<unknown> {
  signal?.throwIfAborted();
  const request = sportsDbRequest(path);
  return request ? transport(request.path, signal) : Promise.resolve(null);
}
