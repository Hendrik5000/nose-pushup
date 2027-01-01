# Alo startup audit

## Findings and scope

- The sign-in screen always rendered both an OAuth container and the “oder mit E-Mail” divider. The independent backend resolver can return an empty provider list (for example if its preview configuration has no providers), and the guest option is independently gated. The production tuple itself contains Google; this finding is not evidence that production Google OAuth is disabled. The UI now omits empty alternatives while leaving all existing sign-in handlers, backend configuration and permissions unchanged.
- The authenticated start frame conditionally included the dock based on the router's current path. That path can differ between the server's pending route and the client hydration, notably when an initial root visit leads to sign-in. The frame now always renders the same dock placeholder markup during SSR and hydration. The existing head script controls its initial route visibility, and the current router controls it after hydration. It remains hidden for login and active games, with no change to auth/session gating or the actual navigation dock.

## Verification

- Local isolated React 19.2 SSR and hydrateRoot test with a router fixture: old frame from server `/` to client `/auth` reproduced the recoverable hydration error. New frame on the same transition produces no recoverable errors and keeps the dock hidden; reverse `/auth` to `/ai` also produces no errors and shows the dock. Temporary test packages are not application dependencies.
- All existing startup-script assertions plus new login visibility and dock-route assertions passed locally (14 tests) with Node 24 native TypeScript transformation.
- Browser coverage includes a fresh desktop root visit without a hydration error, and a cold game link with an initially hidden stable dock. Full CI is the separate acceptance check; this change does not claim production publication.
