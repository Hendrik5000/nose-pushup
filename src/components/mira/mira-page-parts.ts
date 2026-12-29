import { lazyPart } from "@/components/alo/lazy-part";

// Everything on the Mira page that only appears after a tap. Loaded after the chat itself.

export const MiraAiSettingsScreen = lazyPart(() =>
  import("@/components/mira/MiraAiSettingsScreen").then((part) => part.MiraAiSettingsScreen),
);
export const MiraAppSettingsControls = lazyPart(() =>
  import("@/components/mira/MiraAppSettingsControls").then((part) => part.MiraAppSettingsControls),
);
export const MiraConnectorCatalog = lazyPart(() =>
  import("@/components/mira/MiraConnectorCatalog").then((part) => part.MiraConnectorCatalog),
);
export const MiraGallery = lazyPart(() =>
  import("@/components/mira/MiraGallery").then((part) => part.MiraGallery),
);
export const MiraLocal = lazyPart(() =>
  import("@/components/mira/MiraLocal").then((part) => part.MiraLocal),
);
export const MiraMarketplaceDraftsPanel = lazyPart(() =>
  import("@/components/mira/MiraMarketplaceDraftsPanel").then(
    (part) => part.MiraMarketplaceDraftsPanel,
  ),
);
export const MiraPowerPanel = lazyPart(() =>
  import("@/components/MiraPowerPanel").then((part) => part.MiraPowerPanel),
);
export const MiraRunwareTools = lazyPart(
  () => import("@/components/alo/MiraRunwareTools").then((part) => part.MiraRunwareTools),
  { when: (props) => props.open },
);

/** In the order in which they are most likely needed. */
export const MIRA_PAGE_PARTS = [
  MiraAiSettingsScreen,
  MiraMarketplaceDraftsPanel,
  MiraPowerPanel,
  MiraConnectorCatalog,
  MiraGallery,
  MiraAppSettingsControls,
  MiraRunwareTools,
  MiraLocal,
];
