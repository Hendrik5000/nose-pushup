export type AdminAccessStatus = "granted" | "denied" | "unavailable";

/** Do not treat an RPC error, missing response, or truthy stand-in as a granted role. */
export function classifyAdminAccess(data: unknown, error: unknown): AdminAccessStatus {
  if (error || (data !== true && data !== false)) return "unavailable";
  return data === true ? "granted" : "denied";
}

export function resolveLibraryAdminAccess(
  userId: string | null | undefined,
  result: { userId: string; status: AdminAccessStatus } | null,
): AdminAccessStatus | "pending" {
  if (!userId) return "denied";
  if (!result || result.userId !== userId) return "pending";
  return result.status === "granted" || result.status === "denied" ? result.status : "unavailable";
}
