import { useRouterState } from "@tanstack/react-router";

type DisplayedMatch = { pathname: string; routeId: string; search: unknown };
type PageState = { matches: readonly DisplayedMatch[]; location: { pathname: string } };

/**
 * The address of the page that is on screen.
 *
 * `location` already names the next page while it still loads. Layout that depends on the
 * page (dock row, tabs, full-height chat) has to follow what is displayed, otherwise the old
 * page loses its frame for a moment. Use `location` only for "where am I going" feedback.
 */
export function displayedPathname({ matches, location }: PageState): string {
  const page = matches.at(-1);
  return page && page.routeId !== "__root__" ? page.pathname : location.pathname;
}

export function useDisplayedPathname(): string {
  return useRouterState({ select: (state) => displayedPathname(state as PageState) });
}
