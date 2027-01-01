import "./crypto";
import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import * as vault from "expo-secure-store";
const storage = {
  getItem: vault.getItemAsync,
  setItem: vault.setItemAsync,
  removeItem: vault.deleteItemAsync,
};
export const db = createClient(
  "https://brbysefwzeokuelybkro.supabase.co",
  "sb_publishable_1VjnlO9HEBC7Dca-RbAHvg_qb8C71v7",
  { auth: { storage, flowType: "pkce", detectSessionInUrl: false } },
);
