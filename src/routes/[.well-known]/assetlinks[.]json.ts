import { createFileRoute } from "@tanstack/react-router";

// Public upload certificate of the verified Alo Android bundle (31.12.2026).
// Add Google's separate Play app-signing certificate only after it is verified in Play Console.
const SHA256_FINGERPRINTS: string[] = [
  "45:9E:4F:9F:4C:62:76:7D:C9:7F:61:11:D6:50:08:D6:7A:F8:C2:A4:24:B8:46:2B:35:61:8F:8E:D0:4A:E5:EA",
];

export const Route = createFileRoute("/.well-known/assetlinks.json")({
  server: {
    handlers: {
      GET: () =>
        new Response(
          JSON.stringify([
            {
              relation: ["delegate_permission/common.handle_all_urls"],
              target: {
                namespace: "android_app",
                package_name: "app.lovable.nosypushup",
                sha256_cert_fingerprints: SHA256_FINGERPRINTS,
              },
            },
          ]),
          {
            headers: {
              "content-type": "application/json",
              "cache-control": "public, max-age=300",
            },
          },
        ),
    },
  },
});
