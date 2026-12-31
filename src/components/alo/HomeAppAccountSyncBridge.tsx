import { useEffect } from "react";
import { useHomeAppAccountSync } from "@/hooks/use-home-app-account-sync";
import { getAloOwnerEpoch } from "@/lib/alo-store";
import { publishHomeAppSyncStatus } from "@/lib/home-app-sync-status";

/** Runs once in the signed-in layout, even when Alo opens Mira instead of the old Home route. */
export function HomeAppAccountSyncBridge({ userId }: { userId: string }) {
  const epoch = getAloOwnerEpoch();
  const message = useHomeAppAccountSync(userId);
  useEffect(() => publishHomeAppSyncStatus(userId, epoch, message), [userId, epoch, message]);
  return null;
}
