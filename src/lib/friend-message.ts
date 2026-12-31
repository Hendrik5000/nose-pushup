import { supabase } from "@/integrations/supabase/client";

/** The own name as friends see it. */
export async function ownName(userId: string): Promise<string> {
  const { data } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();
  return data?.display_name ?? "Alo";
}

/** Opens the device's own way to send, or copies. Nothing leaves Alo by itself. */
export async function sendToFriends(text: string): Promise<string> {
  if (typeof navigator.share === "function")
    return navigator.share({ text }).then(
      () => "",
      () => "",
    );
  try {
    await navigator.clipboard.writeText(text);
    return "Kopiert. Füge es bei deinem Freund in Nexus ein.";
  } catch {
    return text;
  }
}
