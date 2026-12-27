# Nexus call relay configuration (existing infrastructure only)

Nexus establishes direct WebRTC where possible. If direct ICE cannot find a route, an existing TURN relay can help. These optional server paths do not create or purchase any service and do not change the database.

## Existing coturn with TURN REST auth

Configure `ALO_TURN_URLS` (comma-separated trusted TURN URI list, ideally UDP and TLS on port 443 if supported) and `ALO_TURN_SHARED_SECRET` (existing TURN REST master secret, at least 32 characters) using the existing secure **server-only** environment. The relay must already be configured for time-limited HMAC credentials. Do not copy the master secret to a VITE variable, repository or chat. Credential issuance requires a current authenticated call participant and a recently accepted call; credentials are anchored to acceptance and expire after 30 minutes. No party ID is included in the username.

## Acceptance

1. Confirm the trusted existing relay and its key through the owner's secure secret manager. Never transmit raw secrets to the chat.
2. Confirm genuine separate Alo friend accounts in the approved test environment. Denied users, unrelated users, stale or not-yet-accepted calls receive no relay credentials. No actual microphones or camera access without explicit user consent.
3. Confirm signaling offer/answer, a relay ICE candidate, connection on two different networks, and actual inbound/outbound audio packet flow via the existing call diagnostics. The isolated credential/signaling unit tests are not proof of actual media delivery.
4. Test hang-up, rejected permission, late relay response and direct fallback, then verify the exact deployed live build. If the relay is unavailable, the original direct ICE path remains. Do not label UI configured state as a successful call.

## Turnix Free option

With an authorized free Turnix account, configure a project-specific server secret `ALO_TURNIX_API_TOKEN` and enable `ALO_TURNIX_ENABLED=true`. No signup/payment/credential generation is part of this source change. Each call side checks the documented [current billing plan and quota](https://turnix.io/docs/concepts/usage-limits) before requesting one 30-minute temporary credential; it proceeds only if `current_plan` is exactly FREE, overage false, finite usage below quota. The [credential endpoint](https://turnix.io/docs/api-reference/credentials) returns a trusted regional TURN URI and expiry; unexpected results and 429 stop immediately and leave direct paths unchanged. No paid fallback, no identity/IP/room labels sent to the HTTP credential endpoint. Relay traffic itself necessarily reveals network metadata to the chosen relay. Confirm the Dashboard's actual account plan (provider advertises 10 GB/mo but examples differ); use no payment details.
