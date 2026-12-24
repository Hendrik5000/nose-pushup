/** Scope all asynchronous club results to the account and generation that began them. */
export function createClubAccountScope() {
  let userId: string | null = null;
  let generation = 0;
  let loadId = 0;
  return {
    identity: () => userId,
    setIdentity(next: string | null) {
      if (next === userId) return false;
      userId = next;
      generation++;
      loadId++;
      return true;
    },
    beginLoad: () => ++loadId,
    isLoadCurrent: (id: number) => id === loadId,
    snapshot: () => ({ userId, generation }),
    isCurrent: (scope: { userId: string | null; generation: number }) =>
      scope.userId === userId && scope.generation === generation,
    invalidate() {
      generation++;
      loadId++;
    },
  };
}
