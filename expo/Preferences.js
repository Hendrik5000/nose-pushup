import { View, Text, Pressable, TextInput, LinearGradient, Tint } from "./Theme";
import React, { useState } from "react";
import { Image, Alert } from "react-native";

import { levelProgress } from "./level";
import { filterProfileSettingsGroups, getProfileSettingsCategory } from "./profile-settings";
import User from "lucide-react-native/icons/user-round";
import Activity from "lucide-react-native/icons/activity";
import History from "lucide-react-native/icons/history";
import Friends from "lucide-react-native/icons/users";
import Palette from "lucide-react-native/icons/palette";
import Apps from "lucide-react-native/icons/grid-2x2";
import Next from "lucide-react-native/icons/chevron-right";
import Search from "lucide-react-native/icons/search";
import { db } from "./client";
const row = { flexDirection: "row", alignItems: "center", gap: 14 };
const label = { fontSize: 16, fontWeight: "600", color: "white", letterSpacing: -0.4 };
const sub = { fontSize: 13, color: "#babec4", lineHeight: 19 };
const panel = { borderRadius: 24, backgroundColor: "#191a1e", overflow: "hidden" };
const links = {
  profile: [User, "Profil", "Konto und Fortschritt"],
  apps: [Apps, "Apps", "Mira, Alo Health und Spiele"],
  appearance: [Palette, "Mira-Einstellungen", "Mondlandschaft und Sprachausgabe"],
  training: [Activity, "Übungen", "Übungsübersicht"],
  history: [History, "Training", "Letzte Einheiten ansehen"],
  community: [Friends, "Nexus", "Direktchats und Kontakte"],
};
function Avatar({ name, url }) {
  const safe =
    typeof url === "string" &&
    url.startsWith("https://brbysefwzeokuelybkro.supabase.co/storage/v1/object/public/");
  if (safe)
    return <Image style={{ width: 48, height: 48, borderRadius: 24 }} source={{ uri: url }} />;
  return (
    <View
      style={{
        width: 48,
        height: 48,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 24,
        backgroundColor: "#334963",
      }}
    >
      <Text style={{ ...label, fontSize: 21 }}>{Array.from(name || "A")[0].toUpperCase()}</Text>
    </View>
  );
}
export function Account({ profile, go, details }) {
  const [query, filter] = useState("");
  const lp = levelProgress(profile.xp || 0);
  const groups = filterProfileSettingsGroups(query)
    .map((g) => ({ ...g, categories: g.categories.filter((id) => links[id]) }))
    .filter((g) => g.categories.length);
  return (
    <View style={{ gap: 16 }}>
      <Pressable onPress={() => go("Profil")}>
        <LinearGradient
          colors={["#263443", "#1a1b20"]}
          start={{ x: 0, y: 0.3 }}
          end={{ x: 1, y: 0.7 }}
          style={{ ...panel, padding: 19, gap: 12 }}
        >
          <View
            style={{
              position: "absolute",
              right: -45,
              top: -108,
              width: 192,
              height: 192,
              borderRadius: 96,
              backgroundColor: "#badcff0d",
            }}
          />
          <View style={row}>
            <Avatar name={profile.display_name} url={profile.avatar_url} />
            <View style={{ flex: 1 }}>
              <Text style={{ ...label, fontSize: 24, letterSpacing: -1.2 }}>
                {profile.display_name}
              </Text>
              <Text style={sub}>
                Level {lp.level} · {lp.title}
              </Text>
            </View>
            {!details && <Tint icon={Next} color="#bbb" />}
          </View>
          {profile.xp != null && (
            <>
              <View style={{ height: 7, backgroundColor: "#ffffff18", borderRadius: 6 }}>
                <View
                  style={{
                    height: 7,
                    borderRadius: 6,
                    backgroundColor: "#badcff",
                    width: (lp.isMax ? 100 : 100 * lp.progress) + "%",
                  }}
                />
              </View>
              <Text style={sub}>
                {profile.xp} XP
                {lp.isMax ? "" : " · Noch " + lp.xpToNext + " XP bis Level " + (lp.level + 1)}
              </Text>
            </>
          )}
        </LinearGradient>
      </Pressable>
      {details ? (
        <View style={{ ...panel, padding: 17, gap: 12 }}>
          <Text style={label}>Serie · {profile.current_streak} Tage</Text>
          <Text style={label}>Tagesziel · {profile.daily_goal}</Text>
        </View>
      ) : (
        <>
          <View style={{ ...row, ...panel, paddingHorizontal: 17 }}>
            <Tint icon={Search} size={20} color="#ccc" />
            <TextInput
              style={{ ...label, height: 49, flex: 1 }}
              placeholder="Einstellungen suchen"
              placeholderTextColor="#aaa"
              value={query}
              onChangeText={filter}
              maxLength={200}
            />
          </View>
          {groups.map((g) => (
            <View key={g.title} style={{ gap: 9 }}>
              <Text style={{ ...label, paddingHorizontal: 10 }}>{g.title}</Text>
              <View style={panel}>
                {g.categories.map((id) => {
                  const [Icon, to, description] = links[id];
                  return (
                    <Pressable
                      key={id}
                      onPress={() => go(to)}
                      style={({ pressed }) => ({
                        ...row,
                        padding: 17,
                        backgroundColor: pressed ? "#282930" : "transparent",
                      })}
                    >
                      <Tint icon={Icon} color="#badcff" size={23} />
                      <View style={{ flex: 1 }}>
                        <Text style={label}>
                          {id === "appearance"
                            ? "Mira-Einstellungen"
                            : id === "training"
                              ? "Übungen"
                              : getProfileSettingsCategory(id).title}
                        </Text>
                        <Text style={sub}>{description}</Text>
                      </View>
                      <Tint icon={Next} color="#aaa" size={18} />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          {!groups.length && <Text style={sub}>Keine passenden Einstellungen</Text>}
        </>
      )}
      <Pressable
        style={{ ...panel, padding: 17 }}
        onPress={() =>
          Alert.alert("Auf diesem Gerät abmelden?", undefined, [
            { text: "Abbrechen" },
            {
              text: "Abmelden",
              onPress: async () => {
                const { error } = await db.auth.signOut({ scope: "local" });
                if (error) Alert.alert("Abmeldung fehlgeschlagen");
              },
            },
          ])
        }
      >
        <Text style={{ ...label, color: "#ff9898", textAlign: "center" }}>Abmelden</Text>
      </Pressable>
    </View>
  );
}
export function Contacts({ items, select }) {
  const [term, Q] = useState("");
  const [kind, pick] = useState("all");
  return (
    <View style={{ gap: 8 }}>
      <View style={{ ...row, ...panel, paddingHorizontal: 16 }}>
        <Tint icon={Search} size={18} color="#bbb" />
        <TextInput
          placeholder="Chats durchsuchen"
          placeholderTextColor="#aaa"
          style={{ ...label, flex: 1, height: 46 }}
          value={term}
          onChangeText={Q}
        />
      </View>
      <View style={{ ...row, gap: 5, flexWrap: "wrap" }}>
        {Object.entries({ all: "Alle", dm: "Direkt", group: "Gruppen", room: "Räume" }).map(
          ([id, title]) => (
            <Pressable
              key={id}
              onPress={() => pick(id)}
              style={{
                padding: 11,
                backgroundColor: id === kind ? "#294765" : "#191a1e",
                borderRadius: 24,
              }}
            >
              <Text style={{ color: "white" }}>{title}</Text>
            </Pressable>
          ),
        )}
      </View>
      {items
        .filter((x) => kind === "all" || x.kind === kind)
        .filter((x) => x.other_name?.toLowerCase().includes(term.toLowerCase()))
        .map((x) => (
          <Pressable
            key={x.kind + (x.conversation_id || x.room_id)}
            onPress={() => select(x)}
            style={{ ...row, paddingVertical: 9 }}
          >
            <Avatar name={x.other_name} url={x.other_avatar_url} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={label}>
                {x.other_name}
              </Text>
              <Text style={sub} numberOfLines={1}>
                {x.kind === "group"
                  ? "Gruppe · " + x.members + " Mitglieder"
                  : x.kind === "room"
                    ? "Raum · " + (x.description || x.other_name)
                    : x.is_friend
                      ? "Freund"
                      : "Direktchat"}
              </Text>
            </View>
            <Text style={sub}>
              {x.last_message_at &&
                new Date(x.last_message_at).toLocaleDateString("de-DE", {
                  day: "2-digit",
                  month: "2-digit",
                })}
            </Text>
          </Pressable>
        ))}
    </View>
  );
}
