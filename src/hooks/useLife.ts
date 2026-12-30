import { useCallback, useEffect, useState } from "react";
import { loadLifeFacts } from "@/lib/life-facts";
import { lifeSkills, type LifeSkill } from "@/lib/life-rpg";

/** The six abilities as they stand now: null while loading, "failed" when unreadable. */
export function useLife(userId: string) {
  const [skills, setSkills] = useState<LifeSkill[] | "failed" | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let active = true;
    setSkills(null);
    loadLifeFacts(userId).then(
      (facts) => active && setSkills(lifeSkills(facts)),
      () => active && setSkills("failed"),
    );
    return () => {
      active = false;
    };
  }, [userId, turn]);
  return { skills, retry: useCallback(() => setTurn((before) => before + 1), []) };
}
