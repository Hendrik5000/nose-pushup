import assert from "node:assert/strict";
import test from "node:test";
import {
  initialWorkspaceView,
  workspaceSearchQuery,
  workspaceViewReducer,
} from "../src/lib/alo-workspace-view";

const request = {
  type: "spotlight",
  query: "1+1=",
  userId: "owner",
  epoch: 5,
} as const;

test("the first accepted Spotlight request opens the view with its query in one transition", () => {
  const view = workspaceViewReducer(initialWorkspaceView, request);
  assert.equal(view.open, true);
  assert.equal(view.tab, "search");
  assert.equal(workspaceSearchQuery(view, "owner", 5), "1+1=");
  assert.notEqual(view.searchSeed.id, initialWorkspaceView.searchSeed.id);
  assert.equal(initialWorkspaceView.searchSeed.query, "");
});

test("generic open and selecting an already open search cannot erase the accepted seed", () => {
  const accepted = workspaceViewReducer(initialWorkspaceView, request);
  const reopened = workspaceViewReducer(accepted, { type: "open", open: true });
  const selected = workspaceViewReducer(reopened, { type: "tab", tab: "search" });
  assert.equal(workspaceSearchQuery(selected, "owner", 5), "1+1=");
  assert.equal(selected.searchSeed.id, accepted.searchSeed.id);
});

test("close clears the owner and query; a generic reopen cannot resurrect them", () => {
  const accepted = workspaceViewReducer(initialWorkspaceView, request);
  const closed = workspaceViewReducer(accepted, { type: "open", open: false });
  assert.equal(closed.searchSeed.userId, "");
  assert.equal(closed.searchSeed.query, "");
  const generic = workspaceViewReducer(closed, { type: "open", open: true });
  assert.equal(workspaceSearchQuery(generic, "owner", 5), "");
  assert.notEqual(generic.searchSeed.id, accepted.searchSeed.id);
});

test("leaving the search clears its seed and later Spotlight can safely hand off another query", () => {
  const accepted = workspaceViewReducer(initialWorkspaceView, request);
  const notes = workspaceViewReducer(accepted, { type: "tab", tab: "capture" });
  assert.equal(notes.searchSeed.query, "");
  const generic = workspaceViewReducer(notes, { type: "tab", tab: "search" });
  assert.equal(workspaceSearchQuery(generic, "owner", 5), "");
  const next = workspaceViewReducer(generic, { ...request, query: "90 min in h" });
  assert.equal(workspaceSearchQuery(next, "owner", 5), "90 min in h");
  assert.ok(next.searchSeed.id > accepted.searchSeed.id);
});

test("a seed never crosses an account or epoch and is kept within the query bound", () => {
  const view = workspaceViewReducer(initialWorkspaceView, { ...request, query: "x".repeat(200) });
  assert.equal(workspaceSearchQuery(view, "other-account", 5), "");
  assert.equal(workspaceSearchQuery(view, "owner", 6), "");
  assert.equal(workspaceSearchQuery(view, "owner", 5).length, 120);
});
