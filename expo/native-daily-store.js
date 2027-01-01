import * as vault from "expo-secure-store";
import { createNativeDailyStore } from "./native-daily-tools";

// Both native tools and Mira use the same queue and device store for an owner.
export const nativeDailyStore = createNativeDailyStore(vault);
