import { getAloOwner, getAloOwnerEpoch } from "./alo-store";
import { applyTheme, isThemeId } from "./theme";
import { createThemeChoiceState, saveVerifiedTheme } from "./theme-choice-state";

const state = createThemeChoiceState({
  storage: () => window.localStorage,
  isTheme: isThemeId,
  apply: applyTheme,
  write: async (choice) => {
    const epoch = getAloOwnerEpoch();
    const current = () =>
      getAloOwnerEpoch() === epoch && (getAloOwner() === null || getAloOwner() === choice.user);
    const { supabase } = await import("@/integrations/supabase/client");
    return saveVerifiedTheme(choice, {
      current,
      readUser: async () => {
        const { data, error } = await supabase.auth.getUser();
        return error ? null : (data.user?.id ?? null);
      },
      update: async ({ user, theme }) => {
        const { data, error } = await supabase
          .from("profiles")
          .update({ theme })
          .eq("id", user)
          .select("id,theme")
          .maybeSingle();
        return error ? null : data;
      },
    });
  },
});

export const chooseTheme = state.choose;
export const applyAccountTheme = state.applyAccount;
