import React, { useState, useRef, useEffect } from "react";
import {
  Animated,
  View,
  Text,
  ScrollView,
  TextInput,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  AccessibilityInfo,
} from "react-native";
import { View as ThemeView, Text as ThemeText } from "./Theme";
import { Dawn } from "./Dawn";
import { LiveFog } from "./Horizon";
import { Robot } from "./Art";
import { MIRA_MASCOTS } from "./SoftPets";
import { readMeal } from "./foods";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import Utensils from "lucide-react-native/icons/utensils";
import Paw from "lucide-react-native/icons/paw-print";
import Arrow from "lucide-react-native/icons/arrow-right";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
const ink = { color: "#f8f8f8", fontWeight: "600" },
  sub = { fontSize: 13, color: "#b8b8b8" },
  line = "#ffffff1c",
  panel = "#181818";
const row = { flexDirection: "row", alignItems: "center", gap: 10 };
const button = { minHeight: 44, borderRadius: 15, alignItems: "center", justifyContent: "center" };
const field = {
  height: 48,
  paddingHorizontal: 14,
  borderRadius: 14,
  backgroundColor: "#000",
  color: "white",
  fontSize: 16,
  borderWidth: 1,
  borderColor: line,
};
export function Pets({ selected, pick, items = MIRA_MASCOTS }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {items.map(({ id, label }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected === id }}
          key={id}
          onPress={() => pick(id)}
          style={{
            ...button,
            minWidth: 48,
            flexGrow: 1,
            paddingVertical: 6,
            backgroundColor: "#ffffff0a",
            borderWidth: 2,
            borderColor: selected === id ? "#badcff" : "transparent",
          }}
        >
          <Robot variant={id} width={39} />
          <Text style={{ ...ink, fontSize: 12 }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
/** The selected companion is personal, and is not the Mira product brand. */
export function SelectedCompanion({ selected }) {
  const item = MIRA_MASCOTS.find((pet) => pet.id === selected);
  if (!item) return null;
  return (
    <ThemeView
      testID="mira-personal-companion"
      style={{ ...row, minWidth: 0, borderRadius: 16, padding: 12, backgroundColor: "#181818" }}
    >
      <ThemeView accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Robot variant={item.id} width={44} happy />
      </ThemeView>
      <ThemeView style={{ flex: 1, minWidth: 0 }}>
        <ThemeText style={{ ...ink, fontSize: 14 }}>Dein Begleiter · {item.label}</ThemeText>
        <ThemeText style={{ ...sub, color: "#b9b9b9" }}>Persönliche Auswahl</ThemeText>
      </ThemeView>
    </ThemeView>
  );
}

function Demo({ access }) {
  const { width } = useWindowDimensions();
  const [count, add] = useState(0),
    [words, write] = useState(""),
    [pet, pick] = useState("mochi"),
    [tab, select] = useState(0);
  const meal = readMeal(words);
  const name = MIRA_MASCOTS.find((item) => item.id === pet).label;
  const said =
    count >= 10
      ? count + " Liegestütze. " + name + " ist stolz auf dich."
      : count
        ? name + " zählt mit: noch " + (10 - count) + " bis 10."
        : meal.found.length
          ? name + " hat mitgeschrieben."
          : name + " ist startklar. Und du?";
  const size = Math.max(34, Math.min(48, width * 0.11));
  const hop = useRef(new Animated.Value(0)).current;
  const goal = count >= 10;
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!live || still) return;
      hop.setValue(26);
      Animated.timing(hop, { toValue: 0, duration: 520, useNativeDriver: true }).start();
    });
    return () => {
      live = false;
      hop.stopAnimation();
    };
  }, [pet, goal]);
  return (
    <View
      style={{
        borderRadius: 24,
        overflow: "hidden",
        padding: 12,
        paddingTop: 18,
        gap: 12,
        backgroundColor: "#101c42",
      }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Dawn />
        {LiveFog && <LiveFog style={[StyleSheet.absoluteFill, { opacity: 0.75 }]} />}
      </View>
      <View style={{ ...row, paddingHorizontal: 8, justifyContent: "space-between" }}>
        <Text style={{ ...ink, fontSize: 26, fontWeight: "800", letterSpacing: -1.9 }}>Alo</Text>
        <Pressable
          style={{
            ...button,
            paddingHorizontal: 18,
            borderRadius: 32,
            backgroundColor: "#ffffffe0",
          }}
          onPress={() => access(false)}
        >
          <Text style={{ ...ink, color: "#0c214f", fontSize: 15 }}>Zur Anmeldung</Text>
        </Pressable>
      </View>
      <Text
        style={{
          ...ink,
          paddingHorizontal: 8,
          fontSize: size,
          lineHeight: size,
          fontWeight: "800",
          letterSpacing: -size * 0.07,
          textShadowColor: "#16358677",
          textShadowRadius: 18,
        }}
      >
        Dein Tag.{"\n"}Dein Tempo.
      </Text>
      <View style={{ ...row, alignItems: "flex-end", paddingTop: 12 }}>
        <Animated.View style={{ transform: [{ translateY: hop }] }}>
          <Robot width={112} variant={pet} happy={count > 0 || meal.found.length > 0} />
        </Animated.View>
        <View
          style={{
            flex: 1,
            borderRadius: 18,
            marginBottom: 26,
            paddingHorizontal: 14,
            paddingVertical: 10,
            backgroundColor: "#fffffff0",
          }}
        >
          <View
            style={{
              position: "absolute",
              bottom: 14,
              left: -5,
              width: 12,
              height: 12,
              transform: [{ rotate: "45deg" }],
              backgroundColor: "#fffffff0",
            }}
          />
          <Text accessibilityLiveRegion="polite" style={{ ...ink, color: "#0c214f", fontSize: 15 }}>
            {said}
          </Text>
        </View>
      </View>
      <View style={{ backgroundColor: panel, borderRadius: 22, padding: 14, gap: 14 }}>
        <View style={{ ...row, gap: 6 }}>
          {[Dumbbell, Utensils, Paw].map((Icon, i) => (
            <Pressable
              key={i}
              accessibilityState={{ selected: tab === i }}
              onPress={() => select(i)}
              style={{
                ...button,
                flex: 1,
                gap: 4,
                paddingVertical: 8,
                backgroundColor: tab === i ? "#263b6b" : "transparent",
              }}
            >
              <Icon color="white" size={18} />
              <Text style={ink}>{["Training", "Essen", "Begleiter"][i]}</Text>
            </Pressable>
          ))}
        </View>
        {tab === 0 ? (
          <Pressable
            accessibilityLabel={"Tippe für jeden Liegestütz, bisher " + count}
            onPress={() => add((c) => c + 1)}
            style={{
              ...button,
              overflow: "hidden",
              borderRadius: 18,
              height: 152,
              backgroundColor: "#442419",
            }}
          >
            <View
              style={{
                position: "absolute",
                bottom: 0,
                width: "100%",
                height: Math.min(count * 10, 100) + "%",
                backgroundColor: "#8b3e1a",
              }}
            />
            <Text style={{ ...ink, fontWeight: "700", fontSize: 64 }}>{count}</Text>
            <Text style={{ ...ink, fontSize: 15 }}>Tippe für jeden Liegestütz</Text>
          </Pressable>
        ) : tab === 1 ? (
          <View style={{ gap: 10 }}>
            <Text style={ink}>Was gab es heute?</Text>
            <TextInput
              style={field}
              maxLength={200}
              value={words}
              placeholderTextColor={sub.color}
              onChangeText={write}
              placeholder="Schreib es einfach auf"
            />
            {meal.found.length
              ? meal.found.map(({ food, grams }, i) => (
                  <Text key={i} style={ink}>
                    {food.name} · {Math.round(grams)} g, {Math.round((food.kcal * grams) / 100)}{" "}
                    kcal
                  </Text>
                ))
              : ["Müsli mit Milch", "2 Brötchen mit Käse", "200 g Quark und Banane"].map((item) => (
                  <Pressable style={button} key={item} onPress={() => write(item)}>
                    <Text style={ink}>{item}</Text>
                  </Pressable>
                ))}
            {!!words.trim() && meal.unknown.length > 0 && (
              <Text style={sub}>„{meal.unknown.join(", ")}“ kenne ich noch nicht.</Text>
            )}
          </View>
        ) : (
          <>
            <Pets items={MIRA_MASCOTS.slice(0, 5)} selected={pet} pick={pick} />
            <Text style={sub}>6 weitere kommen mit deinen Trainings dazu.</Text>
          </>
        )}
        <Pressable
          onPress={() => access(true)}
          style={{ ...row, ...button, backgroundColor: "#f8f8f8", height: 50 }}
        >
          <Text style={{ ...ink, color: "#000", fontSize: 15 }}>Mit Konto loslegen</Text>
          <Arrow size={18} color="#000" />
        </Pressable>
        <Text style={{ ...sub, textAlign: "center" }}>
          Nur zum Ausprobieren, hier wird nichts gespeichert.
        </Text>
      </View>
    </View>
  );
}
export function Welcome({ login, email, password, E, P, busy }) {
  const [signup, change] = useState(false),
    [name, setName] = useState(""),
    [show, toggle] = useState(false);
  const scroll = useRef(),
    y = useRef(0);
  const access = (next) => {
    change(next);
    toggle(false);
    requestAnimationFrame(() => scroll.current?.scrollTo({ y: y.current - 12 }));
  };
  const title = signup ? "Konto erstellen" : "Willkommen zurück";
  const EyeIcon = show ? EyeOff : Eye;
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        width: "100%",
        maxWidth: 472,
        alignSelf: "center",
        padding: 12,
        gap: 12,
        paddingBottom: 16,
      }}
    >
      <Demo access={access} />
      <View
        onLayout={(e) => (y.current = e.nativeEvent.layout.y)}
        style={{
          paddingHorizontal: 18,
          paddingTop: 22,
          paddingBottom: 12,
          borderRadius: 24,
          backgroundColor: panel,
          borderWidth: 1,
          borderColor: line,
          gap: 12,
        }}
      >
        <Text style={{ ...ink, fontSize: 26, letterSpacing: -1.43, fontWeight: "800" }}>
          {title}
        </Text>
        <Text style={{ ...sub, fontSize: 14 }}>
          Mit einem Konto hast du auf allen Geräten Zugriff auf deine Daten.
        </Text>
        <Pressable
          disabled={busy}
          accessibilityLabel="Mit Google fortfahren"
          onPress={() => login("Google")}
          style={{ ...button, borderWidth: 1, borderColor: line, marginTop: 6 }}
        >
          <Text style={{ ...ink, fontSize: 15 }}>Google</Text>
        </Pressable>
        <View style={{ ...row, marginTop: 6 }}>
          <View style={{ flex: 1, height: 1, backgroundColor: line }} />
          <Text style={{ ...sub, fontSize: 12 }}>oder mit E-Mail</Text>
          <View style={{ flex: 1, height: 1, backgroundColor: line }} />
        </View>
        {signup && (
          <View style={{ gap: 4 }}>
            <Text style={ink}>Anzeigename</Text>
            <TextInput
              style={field}
              placeholder="z. B. Alex"
              placeholderTextColor={sub.color}
              value={name}
              onChangeText={setName}
              maxLength={60}
            />
          </View>
        )}
        <View style={{ gap: 4 }}>
          <Text style={ink}>E-Mail</Text>
          <TextInput
            style={field}
            value={email}
            onChangeText={E}
            placeholder="du@beispiel.de"
            placeholderTextColor={sub.color}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={255}
          />
        </View>
        <View style={{ gap: 4 }}>
          <Text style={ink}>Passwort</Text>
          <View>
            <TextInput
              style={{ ...field, paddingRight: 52 }}
              secureTextEntry={!show}
              autoComplete={signup ? "new-password" : "current-password"}
              value={password}
              onChangeText={P}
              placeholder="••••••••"
              placeholderTextColor={sub.color}
            />
            <Pressable
              accessibilityLabel={show ? "Passwort verbergen" : "Passwort anzeigen"}
              style={{ ...button, position: "absolute", right: 0, width: 48, height: 48 }}
              onPress={() => toggle(!show)}
            >
              <EyeIcon color={sub.color} size={19} />
            </Pressable>
          </View>
        </View>
        <Pressable
          disabled={busy}
          onPress={() => login(signup ? "signUp" : "signInWithPassword", name.trim())}
          style={{ ...button, backgroundColor: "#f8f8f8", height: 48, opacity: busy ? 0.6 : 1 }}
        >
          <Text style={{ ...ink, color: "#000" }}>
            {busy ? "Bitte warten…" : signup ? title : "Anmelden"}
          </Text>
        </Pressable>
        <Pressable disabled={busy} style={button} onPress={() => access(!signup)}>
          <Text style={{ ...ink, color: "#badcff" }}>
            {signup ? "Bereits registriert? Anmelden" : "Noch kein Konto? Jetzt registrieren"}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}
