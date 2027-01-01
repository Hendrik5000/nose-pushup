/** A synchronous account generation that expires before React renders the next session. */
export type SpotlightLease = {
  owner: string;
  epoch: number;
  current: () => boolean;
};

export function createSpotlightAccountScope() {
  let owner: string | null = null;
  let epoch = 0;
  return {
    update(next: string | null) {
      if (next !== owner) {
        owner = next;
        epoch++;
      }
    },
    capture(expected: string): SpotlightLease {
      const issued = epoch;
      return {
        owner: expected,
        epoch: issued,
        current: () => expected === owner && issued === epoch,
      };
    },
  };
}
