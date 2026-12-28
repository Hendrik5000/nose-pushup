import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { installPageTransitions } from "./lib/alo-page-transition";
import { installDynamicImportRecovery } from "./lib/dynamic-import-recovery";

installDynamicImportRecovery();

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPendingMs: 350,
    defaultPendingMinMs: 180,
    defaultPendingComponent: () => (
      <div className="studio-pending" role="status" aria-label="Ansicht wird geladen">
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </div>
    ),
    defaultPreloadStaleTime: 0,
  });

  installPageTransitions(router);

  return router;
};
