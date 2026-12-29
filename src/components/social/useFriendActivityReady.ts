import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getAloOwner, getAloOwnerEpoch } from "@/lib/alo-store";
import { callSocial } from "@/lib/social";
import { readActivityVersion, type ActivityConsentGateway } from "@/lib/friend-activity-consent";

export const activityConsentApi: ActivityConsentGateway = {
  currentOwner: () => ({ id: getAloOwner(), epoch: getAloOwnerEpoch() }),
  authenticatedUser: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw Error("Konto nicht bestätigt.");
    return data.user;
  },
  rpc: (name, args) => callSocial<unknown>(name, args),
};

/** No controls until the separate optional schema is actually available to this account. */
export function useFriendActivityVersion(ownerId: string | null, epoch: number) {
  const [confirmed, setConfirmed] = useState<{
    ownerId: string;
    epoch: number;
    version: number;
  } | null>(null);
  useEffect(() => {
    let active = true;
    setConfirmed(null);
    if (ownerId) {
      void readActivityVersion(activityConsentApi, { ownerId, epoch }).then((ready) => {
        if (active && ready) setConfirmed({ ownerId, epoch, version: ready });
      });
    }
    return () => {
      active = false;
    };
  }, [ownerId, epoch]);
  return !!confirmed &&
    confirmed.ownerId === ownerId &&
    confirmed.epoch === epoch &&
    getAloOwner() === ownerId &&
    getAloOwnerEpoch() === epoch
    ? confirmed.version
    : 0;
}

export function useFriendActivityReady(ownerId: string | null, epoch: number) {
  return useFriendActivityVersion(ownerId, epoch) > 0;
}
