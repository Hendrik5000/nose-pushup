/** Keep the visible workspace and its one-shot search seed in one state transition.
 * A passive effect from a closed render must never clear a newer accepted Spotlight request.
 */
export type WorkspaceTab =
  | "menu"
  | "today"
  | "search"
  | "capture"
  | "collections"
  | "shortcuts"
  | "privacy"
  | "personal-tools";

type SearchSeed = { query: string; id: number; userId: string; epoch: number };
type WorkspaceView = { open: boolean; tab: WorkspaceTab; searchSeed: SearchSeed };
type WorkspaceViewAction =
  | { type: "open"; open: boolean }
  | { type: "tab"; tab: WorkspaceTab }
  | { type: "spotlight"; query: string; userId: string; epoch: number };

const emptySeed = (id: number): SearchSeed => ({ query: "", id, userId: "", epoch: 0 });
export const initialWorkspaceView: WorkspaceView = {
  open: false,
  tab: "menu",
  searchSeed: emptySeed(0),
};

function clearSeed(seed: SearchSeed): SearchSeed {
  return seed.userId ? emptySeed(seed.id + 1) : seed;
}

export function workspaceViewReducer(
  current: WorkspaceView,
  action: WorkspaceViewAction,
): WorkspaceView {
  switch (action.type) {
    case "spotlight":
      return {
        open: true,
        tab: "search",
        searchSeed: {
          query: action.query.slice(0, 120),
          id: current.searchSeed.id + 1,
          userId: action.userId,
          epoch: action.epoch,
        },
      };
    case "open":
      return {
        ...current,
        open: action.open,
        searchSeed: action.open ? current.searchSeed : clearSeed(current.searchSeed),
      };
    case "tab":
      return {
        ...current,
        tab: action.tab,
        searchSeed: action.tab === "search" ? current.searchSeed : clearSeed(current.searchSeed),
      };
  }
}

export function workspaceSearchQuery(view: WorkspaceView, owner: string, epoch: number): string {
  const { open, tab, searchSeed } = view;
  return open && tab === "search" && searchSeed.userId === owner && searchSeed.epoch === epoch
    ? searchSeed.query
    : "";
}
