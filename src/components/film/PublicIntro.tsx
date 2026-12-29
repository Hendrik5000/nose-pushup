import { useEffect, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { getAloOwner } from "@/lib/alo-store";
import { FeatureIntro } from "./FeatureIntro";

/** For the pages that also work without an account: visitors are remembered as one on this device. */
export function PublicIntro() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => setUserId(getAloOwner() ?? "besuch"), []);
  return userId && <FeatureIntro userId={userId} pathname={pathname} />;
}
