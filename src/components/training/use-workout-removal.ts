import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Takes one saved workout away for good. Only a confirmed answer changes what is shown. */
export function useWorkoutRemoval({
  userId,
  rows,
  onRemoved,
}: {
  userId: string;
  rows: readonly { id: string }[];
  onRemoved: (id: string) => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const scope = useRef(0);

  useEffect(() => {
    setMessage("");
    return () => {
      scope.current += 1;
    };
  }, [userId]);

  const removeWorkout = async (id: string) => {
    if (!userId || lock.current || !rows.some((row) => row.id === id)) return;
    const started = scope.current;
    const unclear = "Löschen konnte nicht bestätigt werden. Bitte lade den Verlauf erneut.";
    lock.current = true;
    setRemoving(id);
    setMessage("");
    try {
      const { data: before, error: beforeError } = await supabase.auth.getUser();
      if (beforeError || before.user?.id !== userId || scope.current !== started) return;
      const { data, error } = await supabase
        .from("workouts")
        .delete()
        .eq("id", id)
        .eq("user_id", userId)
        .select("id");
      const { data: after, error: afterError } = await supabase.auth.getUser();
      if (afterError || after.user?.id !== userId || scope.current !== started) return;
      if (error || data?.length !== 1 || data[0].id !== id) {
        setMessage(unclear);
        return;
      }
      onRemoved(id);
      setMessage("Training gelöscht.");
    } catch {
      if (scope.current === started) setMessage(unclear);
    } finally {
      lock.current = false;
      setRemoving(null);
    }
  };

  return { removing, message, removeWorkout };
}
