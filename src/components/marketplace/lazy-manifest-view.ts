import { lazyPart } from "@/components/alo/lazy-part";

/** A running Alo app inside a chat. Its games and tools are only fetched when a chat has one. */
export const MarketplaceManifestView = lazyPart(() =>
  import("@/components/marketplace/MarketplaceManifestView").then(
    (part) => part.MarketplaceManifestView,
  ),
);
