import { useMemo } from "react";
import { useMiraModels } from "@/components/mira/MiraModelField";
import { otherModels, strongModels } from "@/lib/alo-code/models";
import { findFreeCodeModel, FREE_CODE_MODEL, isFreeCodeModel } from "@/lib/alo-code/omniroute";
import type { AloCodeState } from "@/lib/alo-code/session";
import { useWorkMemory } from "@/lib/use-work-memory";

const NONE: string[] = [];

/** The model the next task goes to. Every visit follows the account Mira choice. */
export function useCodeModel(userId: string, connection: AloCodeState["connection"]) {
  const { model: chosen } = useWorkMemory(userId, "code");
  const { choices, choice, unavailable } = useMiraModels(userId, chosen);
  const own = connection?.ai === "omniroute";
  const offered = connection?.models ?? NONE;
  const free = findFreeCodeModel(offered) ?? FREE_CODE_MODEL;
  const strong = useMemo(() => strongModels(offered, 6), [offered]);
  const others = useMemo(() => otherModels(offered, strong), [offered, strong]);
  const model = own ? (offered.includes(chosen) ? chosen : free) : (choice?.id ?? "");
  const paid = own ? !isFreeCodeModel(model) : Boolean(choice?.paid);
  const name = own ? model : (choice?.name ?? "");
  return {
    own,
    model,
    name,
    paid,
    /** Its name where it may cost money, else null. */
    paidModel: paid ? name : null,
    available: own ? offered.includes(model) : Boolean(choice),
    choice: own ? undefined : choice,
    choices,
    unavailable: own ? "" : unavailable,
    free,
    strong,
    others,
  };
}
