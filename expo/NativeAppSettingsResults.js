import React from "react";
import Bell from "lucide-react-native/icons/bell";
import Gamepad2 from "lucide-react-native/icons/gamepad-2";
import HeartPulse from "lucide-react-native/icons/heart-pulse";
import Next from "lucide-react-native/icons/chevron-right";
import { MiraMark } from "./Art";
import { View, Text, Pressable, LinearGradient, Tint, useTheme } from "./Theme";
import { settingsStops } from "./app-icon-colors";
import { APP_SETTINGS_ENTRIES, filterAppSettingsSearch } from "./app-settings";
import { matchesSettingsSearch } from "./profile-settings";

const routes = {
  mira: { page: "Mira-Einstellungen", Icon: MiraMark, turn: 115, partial: true },
  health: { page: "Health-Einstellungen", Icon: HeartPulse, turn: -40, partial: true },
  alarm: { page: "Wecker", Icon: Bell, turn: -160, partial: true },
  games: { page: "Spieleinstellungen", Icon: Gamepad2, turn: 170, partial: true },
};
const entries = [
  ...APP_SETTINGS_ENTRIES,
  { id: "games", title: "Spiele", description: "Darstellung und Steuerung je Spiel" },
];

export function nativeAppSettingsResults(query, all = false) {
  const ids = all ? entries.map((entry) => entry.id) : filterAppSettingsSearch(query);
  // Retain searches for existing native route names as well as Web keywords.
  if (!all && matchesSettingsSearch("Mira-Einstellungen", query) && !ids.includes("mira"))
    ids.push("mira");
  return entries
    .filter((entry) => ids.includes(entry.id))
    .map((entry) => ({
      ...entry,
      ...routes[entry.id],
      // The native alarm uses Android clock; Alo-owned ringing, game preference sync,
      // provider management and the watch connection are not complete.
      status:
        entry.id === "alarm"
          ? "Android-Uhr · Alo-eigener Klingelton fehlt"
          : entry.id === "games"
            ? "Hilfen je Spiel · auf diesem Gerät"
            : entry.id === "health"
              ? "Health Connect · Uhrauswahl lokal, kein direkter Sensorzugriff"
              : "Mira-Einstellungen öffnen · API-Verwaltung fehlt",
    }));
}

export function NativeAppSettingsResults({ query, all = false, go }) {
  const { light } = useTheme();
  const results = nativeAppSettingsResults(query, all);
  if (!results.length) return null;
  return (
    <View style={{ gap: 4 }}>
      {results.map((entry) => {
        const { Icon, turn, page, title, description, status, partial } = entry;
        const colors = settingsStops(turn, light);
        const unavailable = !page;
        return (
          <Pressable
            key={entry.id}
            accessibilityRole="button"
            accessibilityLabel={
              entry.id === "games" ? "Spiele öffnen" : title + "-Einstellungen öffnen"
            }
            accessibilityHint={status ?? description}
            accessibilityState={{ disabled: unavailable }}
            disabled={unavailable}
            onPress={() => {
              if (page) go?.(page);
            }}
            style={({ pressed }) => ({
              minHeight: 64,
              paddingVertical: 10,
              gap: 12,
              alignItems: "center",
              flexDirection: "row",
              opacity: unavailable ? 0.65 : pressed ? 0.7 : 1,
            })}
          >
            <LinearGradient
              originalColors
              colors={colors.background}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 15.2,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon size={28} color={colors.ink} />
            </LinearGradient>
            <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
              <Text
                style={{ color: "white", fontSize: 16, fontWeight: "600", letterSpacing: -0.4 }}
              >
                {title}
              </Text>
              <Text style={{ color: "#babec4", fontSize: 13, lineHeight: 19 }}>{description}</Text>
              {partial && status && (
                <Text style={{ color: "#babec4", fontSize: 12, lineHeight: 17 }}>{status}</Text>
              )}
            </View>
            {!unavailable && <Tint icon={Next} color="#aaa" size={16} />}
          </Pressable>
        );
      })}
    </View>
  );
}
