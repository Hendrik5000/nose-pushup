export const PUSH_OWNER_KEY = "alo-device-push-owner";

export type PushStatus =
  "checking" | "unsupported" | "sign-in" | "inactive" | "unregistered" | "active" | "unknown";

export function resolvePushStatus(input: {
  supported: boolean;
  authenticated: boolean;
  subscribed: boolean;
  registrationVerified: boolean | null;
  ownerMatches?: boolean;
}): PushStatus {
  if (!input.supported) return "unsupported";
  if (!input.authenticated) return "sign-in";
  if (!input.subscribed) return "inactive";
  if (input.registrationVerified === null) return "unknown";
  return input.registrationVerified && input.ownerMatches === true ? "active" : "unregistered";
}

/** Never silently attach a browser endpoint from an unverified/previous account. */
export function shouldReplaceExistingSubscription(status: PushStatus): boolean {
  return status === "unregistered";
}

export function canChangePush(status: PushStatus): boolean {
  return status === "inactive" || status === "unregistered" || status === "active";
}
