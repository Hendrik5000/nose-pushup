import { useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop, Rect } from "react-native-svg";
import Volume2 from "lucide-react-native/icons/volume-2";
import Vibrate from "lucide-react-native/icons/vibrate";
import Users from "lucide-react-native/icons/users";
import Camera from "lucide-react-native/icons/camera";
import { View, Text, Pressable, TextInput, LinearGradient, Tint } from "./Theme";
import React, { useState, useEffect, useRef } from "react";
import { Image, Alert } from "react-native";

import { levelProgress } from "./level";
import { filterProfileSettingsGroups, getProfileSettingsCategory } from "./profile-settings";
import Next from "lucide-react-native/icons/chevron-right";
import Search from "lucide-react-native/icons/search";
import { db } from "./client";
import {
  createActivityPrivacyConfirmation,
  currentOwner,
  saveDisplayName,
} from "./native-account-privacy";
const row = { flexDirection: "row", alignItems: "center", gap: 14 };
const label = { fontSize: 16, fontWeight: "600", color: "white", letterSpacing: -0.4 };
const sub = { fontSize: 13, color: "#babec4", lineHeight: 19 };
const panel = { borderRadius: 24, backgroundColor: "#191a1e", overflow: "hidden" };
import { Illustration } from "./MarketArt";
import { settingsStops } from "./app-icon-colors";
import { SETTINGS_TURNS } from "./settings-turns";
import { Action } from "./MarketBlocks";
import { createProfileLookAccount, DEFAULT_PROFILE_LOOK, bannerCrop } from "./profile-look-account";
import { Linking, Share } from "react-native";
import { matchesSettingsSearch } from "./profile-settings";
const modes = { dark: "Dunkel", light: "Hell", system: "Automatisch" };

const shortcuts = [
  "Mira-Einstellungen",
  "Health",
  "Training",
  "Nexus",
  "Spiele",
  "Marketplace",
  "Alo News",
  "Postfach",
];
function ToggleRow({ title, description, icon, turn, light, checked, disabled, press }) {
  const colors = settingsStops(turn, light);
  const known = typeof checked === "boolean";
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityState={{ checked: !!checked, disabled: disabled || !known }}
      disabled={disabled || !known}
      onPress={press}
      style={{
        ...row,
        gap: 12,
        minHeight: 60,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
      }}
    >
      <LinearGradient
        originalColors
        colors={colors.background}
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Tint icon={icon} color={colors.ink} size={20} />
      </LinearGradient>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...label, fontSize: 14 }}>{title}</Text>
        <Text style={{ ...sub, fontSize: 12, lineHeight: 16 }}>{description}</Text>
      </View>
      <Text style={{ ...sub, fontSize: 12 }}>
        {disabled || !known ? "–" : checked ? "Ein" : "Aus"}
      </Text>
      <View
        originalColors
        style={{
          width: 42,
          height: 24,
          borderRadius: 12,
          padding: 3,
          alignItems: checked ? "flex-end" : "flex-start",
          backgroundColor: checked
            ? light
              ? "#245c92"
              : "#badcff"
            : light
              ? "#ced3da"
              : "#47494f",
        }}
      >
        <View
          originalColors
          style={{
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: checked && !light ? "#172739" : "white",
          }}
        />
      </View>
    </Pressable>
  );
}
function NameEditor({ profile, account, uid, refreshProfile }) {
  const [edit, change] = useState(null);
  const [message, status] = useState("");
  const [saving, busy] = useState(false);
  const lock = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const ownerReady = currentOwner(account, uid);
  const value = edit?.text ?? profile.display_name ?? "";
  const changed = edit && value.trim() !== (edit.base?.trim() || "");
  async function save() {
    if (!changed || lock.current || !alive.current || !currentOwner(account, uid)) return;
    lock.current = true;
    busy(true);
    const result = await saveDisplayName(db, account, uid, edit.base, value);
    lock.current = false;
    if (!currentOwner(account, uid)) return;
    if (!alive.current) {
      if (result === "saved" || result === "conflict") refreshProfile();
      return;
    }
    busy(false);
    if (result === "saved") {
      change({ base: value.trim() || null, text: value.trim() });
      status("Profil gespeichert.");
      refreshProfile();
    } else if (result === "conflict") {
      refreshProfile();
      status(
        "Der Name wurde inzwischen geändert. Setze die Eingabe zurück, um den aktuellen Namen zu laden.",
      );
    } else status("Speichern konnte nicht bestätigt werden. Deine Änderungen bleiben verfügbar.");
  }
  return (
    <View style={{ ...panel, padding: 16, gap: 12 }}>
      <Text style={label}>Profil bearbeiten</Text>
      <Text style={sub}>Anzeigename</Text>
      <TextInput
        accessibilityLabel="Anzeigename"
        style={{
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 16,
          backgroundColor: "#292a30",
          color: "white",
          fontSize: 16,
        }}
        maxLength={60}
        editable={ownerReady && !saving && profile.display_name !== undefined}
        value={value}
        onChangeText={(text) => {
          if (!alive.current || !currentOwner(account, uid)) return;
          status("");
          change({ base: edit ? edit.base : profile.display_name, text });
        }}
      />
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {message}
        </Text>
      )}
      <Action on disabled={!ownerReady || !changed || saving} press={save}>
        {saving ? "Speichert …" : "Speichern"}
      </Action>
      {!!edit && (
        <Action
          disabled={!ownerReady || saving}
          press={() => {
            if (!alive.current || !currentOwner(account, uid)) return;
            change(null);
            status("");
          }}
        >
          Zurücksetzen
        </Action>
      )}
    </View>
  );
}
function Overview({
  profile,
  control,
  go,
  uid,
  refreshProfile,
  account,
  section,
  openSection,
  query = "",
  filter,
}) {
  const [saving, busy] = useState(false);
  const groups = filterProfileSettingsGroups(query);
  const matches = shortcuts.filter((app) =>
    matchesSettingsSearch(app === "Health" ? "Alo Health Gesundheit" : app, query),
  );
  const state = {
    profile: profile.display_name,
    appearance: modes[control.mode],
    controls:
      "Ton " + (control.sound ? "an" : "aus") + ", Vibration " + (control.haptic ? "an" : "aus"),
    history: profile.current_streak ? profile.current_streak + " Tage in Folge trainiert" : null,
    privacy:
      profile.share_activity == null
        ? null
        : profile.share_activity
          ? "Freunde sehen deine Tageswerte"
          : "Deine Tageswerte siehst nur du",
  };
  function changePrivacy() {
    if (!currentOwner(account, uid) || typeof profile.share_activity !== "boolean") return;
    const value = !profile.share_activity;
    const confirm = createActivityPrivacyConfirmation(db, account, uid, value);
    Alert.alert(value ? "Tageswerte für Freunde freigeben?" : "Tageswerte verbergen?", undefined, [
      { text: "Abbrechen" },
      {
        text: "Speichern",
        onPress: async () => {
          if (!currentOwner(account, uid)) return;
          busy(true);
          const result = await confirm();
          if (!currentOwner(account, uid)) return;
          if (result === "failed") Alert.alert("Freigabe konnte nicht geändert werden.");
          if (result !== "stale") refreshProfile();
          busy(false);
        },
      },
    ]);
  }
  function links(names) {
    return names.map((name) => (
      <Action key={name} press={() => go(name)}>
        {name === "Health" ? "Gesundheit" : name}
      </Action>
    ));
  }
  function device(action) {
    Promise.resolve()
      .then(action)
      .catch(() => Alert.alert("Android-Einstellungen nicht verfügbar."));
  }
  function content(id) {
    switch (id) {
      case "profile":
        return (
          <>
            <NameEditor {...{ profile, account, uid, refreshProfile }} />
            {links(["Profil"])}
          </>
        );
      case "community":
        return links(["Nexus", "Clubs", "Rangliste"]);
      case "history":
        return links(["Training", "Laufen"]);
      case "training":
        return links(["Coach", "Training", "Übungen", "Programme", "Laufen", "Calisthenics"]);
      case "apps":
        return links(shortcuts);
      case "appearance":
        return (
          <>
            {Object.entries(modes).map(([key, name]) => (
              <Action
                key={key}
                disabled={!control.ready}
                on={control.mode === key}
                press={() => control.save({ mode: key })}
              >
                {name}
              </Action>
            ))}
            {links(["Mira-Einstellungen", "Apps"])}
          </>
        );
      case "controls":
        return (
          <>
            <Text style={label}>Feedback</Text>
            <ToggleRow
              title="Sound"
              description="Kurze Signaltöne, zum Beispiel bei Wiederholungen und Erfolgen."
              icon={Volume2}
              turn={40}
              light={control.light}
              checked={control.sound}
              disabled={!control.ready}
              press={() => control.save({ sound: !control.sound })}
            />
            <ToggleRow
              title="Vibration"
              description="Haptische Rückmeldung auf unterstützten Geräten."
              icon={Vibrate}
              turn={70}
              light={control.light}
              checked={control.haptic}
              disabled={!control.ready}
              press={() => control.save({ haptic: !control.haptic })}
            />
            <Action press={control.tap}>Feedback testen</Action>
          </>
        );
      case "notifications":
        return (
          <>
            {links(["Postfach"])}
            <Action
              press={() =>
                device(() =>
                  Linking.sendIntent("android.settings.APP_NOTIFICATION_SETTINGS", [
                    { key: "android.provider.extra.APP_PACKAGE", value: "app.lovable.nosypushup" },
                  ]),
                )
              }
            >
              Android-Benachrichtigungen
            </Action>
          </>
        );
      case "privacy":
        return (
          <>
            <Text style={label}>Aktivität teilen</Text>
            <ToggleRow
              title="Aktivität mit Freunden teilen"
              description="Angenommene Freunde sehen, wie viel du an einem Tag trainiert hast."
              icon={Users}
              turn={-60}
              light={control.light}
              checked={profile.share_activity}
              disabled={saving || !currentOwner(account, uid)}
              press={changePrivacy}
            />
          </>
        );
      case "security":
        return (
          <>
            <Action press={() => device(() => Linking.openSettings())}>App-Berechtigungen</Action>
            {links(["Profil"])}
          </>
        );
      case "alo-lokal":
        return (
          <>
            <Action
              press={() =>
                device(() => Linking.sendIntent("android.settings.ACCESSIBILITY_SETTINGS"))
              }
            >
              Schrift und Bedienungshilfen
            </Action>
            <Action
              press={() =>
                Share.share({
                  message: JSON.stringify(
                    {
                      Anzeigename: profile.display_name,
                      XP: profile.xp,
                      Tagesziel: profile.daily_goal,
                      Serie: profile.current_streak,
                    },
                    null,
                    2,
                  ),
                }).catch(() => Alert.alert("Teilen fehlgeschlagen"))
              }
            >
              Profilübersicht teilen
            </Action>
          </>
        );
      case "support":
        return (
          <>
            <Text style={sub}>
              Halte einen Chat gedrückt, um ihn als Favorit zu markieren. Unter Apps → Bearbeiten
              kannst du das Dock und deine Ordner anpassen.
            </Text>
            {links(["Alo News", "Apps"])}
          </>
        );
    }
  }
  const selected = getProfileSettingsCategory(section);
  if (selected) {
    const colors = settingsStops(SETTINGS_TURNS[section], control.light);
    return (
      <View style={{ gap: 20 }}>
        {section !== "notifications" && (
          <LinearGradient
            originalColors
            colors={colors.background}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ ...row, gap: 16, padding: 16, borderRadius: 24 }}
          >
            <View
              originalColors
              style={{
                width: 56,
                height: 56,
                borderRadius: 18.4,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: control.light ? "#ffffff80" : "#00000040",
              }}
            >
              <Illustration id={section} size={38.4} color={colors.ink} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                originalColors
                accessibilityLiveRegion="polite"
                style={{ ...label, fontSize: 17, color: colors.ink }}
              >
                {state[section] || selected.subtitle}
              </Text>
              {!!state[section] && (
                <Text originalColors style={{ ...sub, color: colors.ink }}>
                  {selected.subtitle}
                </Text>
              )}
            </View>
          </LinearGradient>
        )}
        <View style={{ gap: 10 }}>{content(section)}</View>
      </View>
    );
  }
  return (
    <View style={{ gap: 20 }}>
      <View style={{ ...row, paddingHorizontal: 14, borderRadius: 24, backgroundColor: "#191919" }}>
        <Tint icon={Search} size={19} color="#ccc" />
        <TextInput
          style={{ flex: 1, minHeight: 44, color: "white", fontSize: 16 }}
          placeholder="In Einstellungen suchen"
          placeholderTextColor="#aaa"
          value={query}
          onChangeText={(v) => {
            filter(v);
          }}
          maxLength={200}
        />
      </View>
      {!!matches.length && (
        <View style={{ gap: 8 }}>
          <Text style={label}>App-Einstellungen</Text>
          {links(matches)}
        </View>
      )}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 4 }}>
          <Text style={{ ...label, paddingHorizontal: 4, fontSize: 18 }}>{g.title}</Text>
          {g.categories.map((id) => {
            const category = getProfileSettingsCategory(id),
              colors = settingsStops(SETTINGS_TURNS[id], control.light);
            return (
              <View key={id}>
                <Pressable
                  accessibilityLabel={category.title + " öffnen"}
                  accessibilityRole="button"
                  style={{ ...row, minHeight: 64, paddingVertical: 10, gap: 12 }}
                  onPress={() => openSection(id)}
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
                      justifyContent: "center",
                      alignItems: "center",
                    }}
                  >
                    <Illustration id={id} size={30.4} color={colors.ink} />
                  </LinearGradient>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={label}>{category.title}</Text>
                    <Text style={sub}>
                      {query.trim() ? category.subtitle : state[id] || category.subtitle}
                    </Text>
                  </View>
                  <Tint icon={Next} color="#aaa" size={16} />
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
      {!groups.length && !matches.length && (
        <>
          <Text style={sub}>Keine passenden Einstellungsbereiche.</Text>
          <Action press={() => filter("")}>Suche zurücksetzen</Action>
        </>
      )}
    </View>
  );
}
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
export { Avatar };
const banners = [
  ["#9bddff", "#bdc0ff"],
  ["#282550", "#ad8de2"],
  ["#085c6d", "#7ed6bc"],
  ["#9d375f", "#ffc482"],
  ["#0b1f4b", "#5b3fd1"],
  ["#4a1f0c", "#c2621b", "#ffd28a"],
];
const bannerNames = ["Deine Farbe", "Dämmerung", "Lagune", "Morgenrot", "Nordlicht", "Kupfer"];
const lookMessages = {
  loading: "Kontobanner wird geladen …",
  ready: "Banner · im Konto gespeichert",
  empty: "Noch kein Kontobanner gespeichert.",
  saving: "Kontobanner wird gespeichert …",
  guest: "Gastkonto: Kontobanner nicht verfügbar.",
  unavailable: "Kontobanner nicht verfügbar. Vorhandene Gerätewahl bleibt unverändert.",
  conflict: "Auf einem anderen Gerät geändert. Bitte Kontostand erneut laden.",
  unconfirmed: "Änderung nicht bestätigt. Bitte Kontostand erneut laden.",
};
export function ProfileBanner({ look, height, edit, onToggle }) {
  const [bounds, setBounds] = useState(null),
    [size, setSize] = useState(null);
  const own = look.banner === "own" && look.picture;
  const crop =
    own && bounds && size?.picture === look.picture
      ? bannerCrop(bounds.width, bounds.height, size.width, size.height, look.place)
      : null;
  return (
    <Pressable
      accessibilityLabel="Profilbanner ändern"
      accessibilityState={{ expanded: edit }}
      onPress={onToggle}
    >
      <LinearGradient
        originalColors
        colors={banners[own ? 0 : look.banner]}
        start={{ x: 0, y: 0.15 }}
        end={{ x: 1, y: 0.85 }}
        locations={look.banner === 5 ? [0, 0.55, 1] : undefined}
        style={{ height, borderRadius: 24, overflow: "hidden" }}
        onLayout={(e) => setBounds(e.nativeEvent.layout)}
      >
        {look.banner === 4 && (
          <Svg width="100%" height="100%" style={{ position: "absolute" }}>
            <Defs>
              <RadialGradient id="nordlicht" cx="20%" cy="100%" rx="70%" ry="130%">
                <Stop offset="0" stopColor="#38f2a8" stopOpacity={0.8} />
                <Stop offset="1" stopColor="#38f2a8" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#nordlicht)" />
          </Svg>
        )}
        {own && (
          <Image
            source={{ uri: look.picture }}
            resizeMode="cover"
            accessibilityLabel="Eigenes Kontobanner"
            onLoad={(event) =>
              setSize({
                picture: look.picture,
                width: event.nativeEvent.source.width,
                height: event.nativeEvent.source.height,
              })
            }
            style={{ position: "absolute", ...(crop || { width: "100%", height: "100%" }) }}
          />
        )}
        <View
          originalColors
          style={{
            alignSelf: "flex-end",
            margin: 8,
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#0008",
          }}
        >
          <Camera color="white" size={20} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}
export function ProfileLookEditor({ look, ready, onSave }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ ...row, gap: 4, flexWrap: "wrap", justifyContent: "center" }}>
        {banners.map((colors, i) => (
          <Pressable
            disabled={!ready}
            key={i}
            accessibilityRole="button"
            accessibilityLabel={"Banner " + (i + 1) + " · " + bannerNames[i]}
            accessibilityState={{ selected: look.banner === i, disabled: !ready }}
            onPress={() => onSave({ banner: i })}
            style={{
              padding: 3,
              borderRadius: 16,
              borderWidth: 2,
              borderColor: i === look.banner ? "#badcff" : "transparent",
            }}
          >
            <LinearGradient
              originalColors
              colors={colors}
              style={{ width: 34, height: 34, borderRadius: 12 }}
            />
          </Pressable>
        ))}
      </View>
      {look.picture !== "" && (
        <Action
          disabled={!ready}
          on={look.banner === "own"}
          press={() => onSave({ banner: "own" })}
        >
          Eigenes Bild
        </Action>
      )}
      {look.banner === "own" && (
        <View style={{ ...row, flexWrap: "wrap" }}>
          <Action
            disabled={!ready || look.place === 0}
            press={() => onSave({ place: Math.max(0, look.place - 10) })}
          >
            Nach oben
          </Action>
          <Text style={sub}>{look.place} %</Text>
          <Action
            disabled={!ready || look.place === 100}
            press={() => onSave({ place: Math.min(100, look.place + 10) })}
          >
            Nach unten
          </Action>
        </View>
      )}
      <Action disabled={!ready} on={look.frame} press={() => onSave({ frame: !look.frame })}>
        Profilrahmen {look.frame ? "an" : "aus"}
      </Action>
      <Text style={sub}>Neue Bilder lassen sich weiterhin in der Web-App hochladen.</Text>
    </View>
  );
}
function ProfileHero({ uid, profile, go, control, account }) {
  const { width } = useWindowDimensions();
  const [sync] = useState(() => createProfileLookAccount(db, account));
  const [view, setView] = useState({ status: "loading", look: DEFAULT_PROFILE_LOOK });
  const [edit, show] = useState(false);
  const alive = useRef(true),
    working = useRef(false);
  const current = () => alive.current && currentOwner(account, uid);
  async function loadLook() {
    if (!current() || working.current) return;
    working.current = true;
    setView({ status: "loading", look: DEFAULT_PROFILE_LOOK });
    const result = await sync.read();
    working.current = false;
    if (!current()) return;
    setView({
      status: result.status === "ready" && !result.row ? "empty" : result.status,
      look:
        result.status === "ready"
          ? (result.row?.value ?? DEFAULT_PROFILE_LOOK)
          : DEFAULT_PROFILE_LOOK,
    });
  }
  useEffect(() => {
    alive.current = true;
    loadLook();
    return () => {
      alive.current = false;
    };
  }, []);
  const look = current() ? view.look : DEFAULT_PROFILE_LOOK;
  const status = current() ? view.status : "unavailable";
  const ready = current() && (status === "ready" || status === "empty");
  async function save(change) {
    if (!ready || !current() || working.current) return;
    working.current = true;
    setView({ status: "saving", look });
    const result = await sync.save(change);
    working.current = false;
    if (!current()) return;
    setView({
      status: result.status === "saved" ? "ready" : result.status,
      look: result.status === "saved" ? result.value : look,
    });
  }
  const lp = levelProgress(profile.xp || 0),
    fraction = lp.isMax ? 1 : lp.progress;
  return (
    <View style={{ gap: 14 }}>
      <ProfileBanner
        key={uid + ":" + (account?.epoch ?? "none")}
        {...{
          look,
          height: Math.min(168, Math.max(96, width * 0.26)),
          edit,
          onToggle: () => show(!edit),
        }}
      />
      <Pressable
        onPress={() => go("Profil")}
        style={{ alignItems: "center", alignSelf: "center", marginTop: -62 }}
      >
        <View
          style={{
            width: 112,
            height: 112,
            borderRadius: 56,
            backgroundColor: "#000000",
            borderWidth: look.frame ? 2 : 0,
            borderColor: "#9bddff",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Svg width={112} height={112} style={{ position: "absolute" }} viewBox="0 0 112 112">
            <Circle
              cx={56}
              cy={56}
              r={52}
              fill="none"
              stroke={control.light ? "#0002" : "#fff2"}
              strokeWidth={5}
            />
            <Circle
              cx={56}
              cy={56}
              r={52}
              fill="none"
              stroke={control.light ? "#2069b8" : "#9bddff"}
              strokeWidth={5}
              strokeLinecap="round"
              strokeDasharray={[327 * fraction, 327 * (1 - fraction)]}
              transform="rotate(-90 56 56)"
            />
          </Svg>
          <View style={{ transform: [{ scale: 92 / 48 }] }}>
            <Avatar name={profile.display_name} url={profile.avatar_url} />
          </View>
        </View>
        <Text style={{ ...label, marginTop: 8, fontSize: 24, fontWeight: "700" }}>
          {profile.display_name}
        </Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{ ...sub, textAlign: "center" }}>
        {lookMessages[status] || lookMessages.unavailable}
      </Text>
      {edit && (
        <>
          <ProfileLookEditor look={look} ready={ready} onSave={save} />
          {status !== "loading" && status !== "saving" && status !== "guest" && (
            <Action press={loadLook}>Kontostand erneut laden</Action>
          )}
        </>
      )}
      <View style={{ ...row, gap: 0 }}>
        {[
          ["Level " + lp.level, lp.title],
          [
            profile.current_streak ?? "–",
            profile.current_streak === 1 ? "Tag Serie" : "Tage Serie",
          ],
          [profile.xp ?? "–", "XP"],
        ].map(([value, name], i) => (
          <View
            key={i}
            style={{
              flex: 1,
              alignItems: "center",
              borderLeftWidth: i ? 1 : 0,
              borderColor: "#ffffff22",
            }}
          >
            <Text style={{ ...label, fontSize: 18 }}>{value}</Text>
            <Text style={sub}>{name}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 5 }}>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Fortschritt zum nächsten Level"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(fraction * 100) }}
          style={{ height: 7, backgroundColor: "#ffffff18", borderRadius: 6 }}
        >
          <View
            style={{
              height: 7,
              borderRadius: 6,
              backgroundColor: "#9bddff",
              width: fraction * 100 + "%",
            }}
          />
        </View>
        <Text style={sub}>
          {lp.isMax
            ? "Höchstes Level erreicht"
            : "Noch " + lp.xpToNext + " XP bis Level " + (lp.level + 1)}
        </Text>
      </View>
    </View>
  );
}
export function Account({
  profile,
  go,
  details,
  control,
  uid,
  refreshProfile,
  account,
  section,
  openSection,
  query,
  filter,
}) {
  const props = {
    profile,
    go,
    uid,
    control,
    refreshProfile,
    account,
    section,
    openSection,
    query,
    filter,
  };
  if (section) return <Overview {...props} />;
  return (
    <View style={{ gap: 16 }}>
      <ProfileHero
        key={uid + ":" + (account?.epoch ?? "none")}
        {...{ uid, profile, go, control, account }}
      />
      {details ? (
        <View style={{ ...panel, padding: 17, gap: 12 }}>
          <NameEditor {...props} />
          <Text style={label}>Serie · {profile.current_streak} Tage</Text>
          <Text style={label}>Tagesziel · {profile.daily_goal}</Text>
        </View>
      ) : (
        <Overview {...props} />
      )}
      <Pressable
        style={{ ...panel, padding: 17 }}
        disabled={!currentOwner(account, uid)}
        onPress={() => {
          if (!currentOwner(account, uid)) return;
          let used = false;
          Alert.alert("Auf diesem Gerät abmelden?", undefined, [
            { text: "Abbrechen" },
            {
              text: "Abmelden",
              onPress: async () => {
                if (used || !currentOwner(account, uid)) return;
                used = true;
                try {
                  const { error } = await db.auth.signOut({ scope: "local" });
                  if (error && currentOwner(account, uid)) Alert.alert("Abmeldung fehlgeschlagen");
                } catch {
                  if (currentOwner(account, uid)) Alert.alert("Abmeldung fehlgeschlagen");
                }
              },
            },
          ]);
        }}
      >
        <Text style={{ ...label, color: "#ff9898", textAlign: "center" }}>Abmelden</Text>
      </Pressable>
    </View>
  );
}
