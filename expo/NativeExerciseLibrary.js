import { takeMuscleExerciseIntent } from "./native-muscles";
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, useWindowDimensions } from "react-native";
import Search from "lucide-react-native/icons/search";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import Play from "lucide-react-native/icons/play";
import Hand from "lucide-react-native/icons/hand";
import Smartphone from "lucide-react-native/icons/smartphone";
import Timer from "lucide-react-native/icons/timer";
import Zap from "lucide-react-native/icons/zap";
import Dumbbell from "lucide-react-native/icons/dumbbell";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  LinearGradient,
  Tint,
  useTheme,
} from "./Theme";
import { Figure } from "./Figure";
import { FIGURES } from "./poses";
import { Workout } from "./Workout";
import { useLocal } from "./MarketBlocks";
import { db } from "./client";
import { amount, daysAgo } from "./exercise-library";
import { exerciseTurn, exerciseFamily } from "./exercise-tone";
import { nativeDockStops, nativeExerciseStops } from "./app-icon-colors";
import {
  nativeExerciseLibraryData,
  nativeExerciseView,
  toggleNativeExerciseFavorite,
  validExerciseFavorites,
} from "./native-exercise-library";

const COUNTED_BY = {
  touch: ["Nase", Hand],
  motion_vertical: ["Sensor", Smartphone],
  timer: ["Stoppuhr", Timer],
  combo: ["Nase und Sprung", Zap],
};
const row = { flexDirection: "row", alignItems: "center" };
const center = { alignItems: "center", justifyContent: "center" };
const title = { color: "white", fontWeight: "700", letterSpacing: -0.3 };
const muted = { color: "#bbb", fontSize: 13, lineHeight: 18 };
const card = {
  backgroundColor: "#181818",
  borderColor: "#ffffff1f",
  borderWidth: 1,
  borderRadius: 24,
};
const gradient = { start: { x: 0.15, y: 0 }, end: { x: 0.85, y: 1 } };
const press = (pressed, reduce = true) =>
  pressed ? (reduce ? { opacity: 0.85 } : { transform: [{ scale: 0.97 }] }) : {};

// Only start the short Web demonstration once a card enters the visible area.
const pendingStages = new Set();
export function checkExerciseStages() {
  for (const check of pendingStages) check();
}
export function stageVisible(y, height, screen) {
  return height > 0 && Math.min(y + height, screen) - Math.max(0, y) >= height * 0.6;
}
function Stage({ id: exerciseId, tone, height, hero = false }) {
  const id = exerciseFamily(exerciseId);
  const host = useRef(null);
  const [visible, reveal] = useState(false);
  const { height: screen } = useWindowDimensions();
  useEffect(() => {
    if (visible || !Object.hasOwn(FIGURES, id)) return;
    const check = () =>
      host.current?.measureInWindow?.((_x, y, _width, h) => {
        if (pendingStages.has(check) && stageVisible(y, h, screen)) {
          pendingStages.delete(check);
          reveal(true);
        }
      });
    pendingStages.add(check);
    check();
    return () => pendingStages.delete(check);
  }, [visible, screen, id]);
  const figure = Object.hasOwn(FIGURES, id) ? (
    <Figure previewVisible={visible} id={id} width="86%" height="88%" color={tone.ink} />
  ) : (
    <Dumbbell size={36} color={tone.ink} />
  );
  const art = (
    <View
      ref={host}
      collapsable={false}
      style={{ width: "100%", height: "100%", ...center }}
      onLayout={checkExerciseStages}
    >
      {figure}
    </View>
  );
  return hero ? (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ ...center, height, overflow: "hidden" }}
    >
      {art}
    </View>
  ) : (
    <LinearGradient
      originalColors
      colors={tone.background}
      {...gradient}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ ...center, height, borderRadius: 18, overflow: "hidden" }}
    >
      {art}
    </LinearGradient>
  );
}

function Best({ best, unit }) {
  if (best === null)
    return <Text style={{ ...muted, marginTop: "auto" }}>Bestwert nicht geladen</Text>;
  if (best === 0) return <Text style={{ ...muted, marginTop: "auto" }}>Noch kein Bestwert</Text>;
  return (
    <View style={{ marginTop: "auto" }}>
      <Text style={{ ...muted, fontSize: 12 }}>Bestwert</Text>
      <Text style={{ ...title, fontSize: 24, lineHeight: 28, fontVariant: ["tabular-nums"] }}>
        {amount(best, unit)}
      </Text>
    </View>
  );
}

function Hero({ exercise, tone, last, best, setsUnavailable, width, fontScale, reduce, start }) {
  const wide = width >= 700 && fontScale <= 1.15;
  const stack = width < 360 || fontScale > 1.2;
  const caption = last
    ? `Zuletzt ${daysAgo(last.created_at)}: ${amount(last.count, exercise.unit)}${exercise.unit === "reps" ? " Wiederholungen" : ""}`
    : best > 0
      ? `Bestwert ${amount(best, exercise.unit)}`
      : exercise.description;
  const art = (
    <Stage
      id={exercise.id}
      tone={tone}
      height={wide ? 152 : Math.min(176, Math.max(128, width * 0.38))}
      hero
    />
  );
  const detail = (
    <View style={{ flex: wide || !stack ? 1 : undefined, minWidth: 0, gap: 2 }}>
      <Text originalColors style={{ color: tone.ink, fontSize: 14 }}>
        {last ? "Weiter mit" : setsUnavailable ? "Übung starten" : "Dein Start"}
      </Text>
      <Text originalColors style={{ ...title, color: tone.ink, fontSize: wide ? 32 : 24 }}>
        {exercise.name}
      </Text>
      {!!caption && (
        <Text originalColors style={{ color: tone.ink, fontSize: 14, lineHeight: 19 }}>
          {caption}
        </Text>
      )}
    </View>
  );
  const button = (
    <View
      originalColors
      style={{
        ...row,
        ...center,
        minHeight: 48,
        borderRadius: 999,
        gap: 8,
        paddingHorizontal: 18,
        minWidth: width >= 380 ? 131 : 112,
        backgroundColor: tone.ink,
      }}
    >
      <Play size={16} color={tone.background[0]} fill={tone.background[0]} />
      <Text originalColors style={{ fontSize: 16, fontWeight: "700", color: tone.background[0] }}>
        Starten
      </Text>
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[`${last ? "Weiter mit" : "Starten"} ${exercise.name}`, caption]
        .filter(Boolean)
        .join(" · ")}
      onPress={start}
      style={({ pressed }) => press(pressed, reduce)}
    >
      <LinearGradient
        originalColors
        colors={tone.background}
        {...gradient}
        style={{ borderRadius: 26, padding: 16, gap: 4 }}
      >
        {wide ? (
          <View style={{ ...row, gap: 24 }}>
            <View style={{ width: 272 }}>{art}</View>
            {detail}
            {button}
          </View>
        ) : (
          <>
            {art}
            <View style={stack ? { gap: 8 } : { ...row, gap: 16 }}>
              {detail}
              {button}
            </View>
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

function Card({ exercise, tone, best, last, favorite, ready, toggle, start, reduce, light }) {
  const [counted, Icon] = COUNTED_BY[exercise.detection_type];
  const automatic =
    (exercise.detection_type === "touch" && exercise.unit === "reps") ||
    (exercise.detection_type === "timer" && exercise.unit === "seconds");
  const modeLabel = automatic
    ? "Zählart: " + counted
    : counted + " im Test · standardmäßig manuell";
  return (
    <View style={{ flex: 1, minWidth: 0, ...card }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          `${exercise.name} starten`,
          modeLabel,
          best === null
            ? "Bestwert nicht geladen"
            : best === 0
              ? "Noch kein Bestwert"
              : `Bestwert ${amount(best, exercise.unit)}`,
          last ? `Zuletzt ${daysAgo(last.created_at)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        onPress={start}
        style={({ pressed }) => ({
          flex: 1,
          padding: 8,
          paddingBottom: 14,
          ...press(pressed, reduce),
        })}
      >
        <Stage id={exercise.id} tone={tone} height={104} />
        <View style={{ marginHorizontal: 6, marginTop: 12, flex: 1, minWidth: 0 }}>
          <Text style={{ ...title, fontSize: 17, lineHeight: 22 }}>{exercise.name}</Text>
          <View style={{ ...row, gap: 5, marginTop: 2, marginBottom: 10 }}>
            <Tint icon={Icon} size={14} color="#bbb" />
            <Text style={{ ...muted, fontSize: 13, flexShrink: 1 }} accessibilityLabel={modeLabel}>
              {automatic ? counted : counted + " · Test"}
            </Text>
          </View>
          <Best best={best} unit={exercise.unit} />
          {last && <Text style={muted}>Zuletzt {daysAgo(last.created_at)}</Text>}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${exercise.name} als Favorit`}
        accessibilityState={{ selected: favorite, disabled: !ready }}
        disabled={!ready}
        onPress={toggle}
        style={({ pressed }) => ({
          ...center,
          position: "absolute",
          right: 8,
          top: 8,
          width: 44,
          height: 44,
          opacity: !ready || pressed ? 0.5 : 1,
        })}
      >
        <Star
          size={20}
          color={favorite ? (light ? "#a35f00" : "#ffc53d") : tone.ink}
          fill={favorite ? (light ? "#d98b00" : "#ffc53d") : "none"}
        />
      </Pressable>
    </View>
  );
}

function Path({ path, light, reduce, open }) {
  const tone = nativeExerciseStops(exerciseTurn(path.id), light);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${path.name} öffnen`}
      onPress={open}
      style={({ pressed }) => ({
        ...card,
        padding: 8,
        paddingRight: 14,
        ...row,
        gap: 14,
        ...press(pressed, reduce),
      })}
    >
      <View style={{ width: 104 }}>
        <Stage id={path.id} tone={tone} height={80} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ ...title, fontSize: 17 }}>{path.name}</Text>
        <Text style={muted}>{path.next ? `Als Nächstes ${path.next}` : "Stand nicht geladen"}</Text>
        <View
          accessible
          accessibilityLabel={
            path.mastered === null
              ? `${path.steps.length} Stufen`
              : `${path.mastered} von ${path.steps.length} Stufen geschafft`
          }
          style={{ ...row, gap: 4, maxWidth: 176, marginTop: 6 }}
        >
          {path.steps.map(({ id, status }) => (
            <View
              originalColors
              key={id}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                backgroundColor:
                  status === "mastered"
                    ? tone.ink
                    : status === "active"
                      ? tone.background[0]
                      : light
                        ? "#00000024"
                        : "#ffffff24",
                ...(status === "active" ? { borderWidth: 1.5, borderColor: tone.ink } : {}),
              }}
            />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

export function NativeExerciseLibraryView({
  data,
  query,
  changeQuery,
  favorites,
  favoritesOnly,
  setFavoritesOnly,
  favoritesReady,
  toggleFavorite,
  startExercise,
  openPath,
  status,
  retry,
}) {
  const { width, fontScale = 1 } = useWindowDimensions();
  const { light } = useTheme();
  const [measured, measure] = useState(0);
  const [reduce, setReduce] = useState(true);
  useEffect(() => {
    let alive = true,
      changed = false;
    const subscription = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (value) => {
      changed = true;
      if (alive) setReduce(!!value);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive && !changed) setReduce(!!value);
      })
      .catch(() => {});
    return () => {
      alive = false;
      subscription?.remove();
    };
  }, []);

  const contentWidth = measured || Math.min(1152, width) - (width >= 640 ? 64 : 48);
  if (!data)
    return (
      <View style={{ gap: 16, paddingVertical: 24 }}>
        <Text accessibilityLiveRegion="polite" style={{ ...muted, textAlign: "center" }}>
          {status || "Übungen werden geladen …"}
        </Text>
        {!!status && status !== "Übungen werden geladen …" && (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={{ ...center, minHeight: 44 }}
          >
            <Text style={{ ...title, color: "#badcff" }}>Erneut versuchen</Text>
          </Pressable>
        )}
      </View>
    );
  const model = nativeExerciseView(data, query, favorites, favoritesOnly);
  const columns =
    fontScale > 1.35
      ? 1
      : width < 520
        ? 2
        : Math.max(2, Math.floor((contentWidth + 12) / ((width >= 1100 ? 208 : 168) + 12)));
  const rows = [];
  for (let i = 0; i < model.found.length; i += columns)
    rows.push(model.found.slice(i, i + columns));
  const clear = () => {
    changeQuery("");
    setFavoritesOnly(false);
  };
  const filterSelected = favoritesOnly;
  return (
    <View
      onLayout={(event) => measure(event.nativeEvent.layout.width)}
      style={{ gap: 24, minWidth: 0, paddingBottom: 24 }}
    >
      <View style={{ ...row, gap: 8 }}>
        <View
          style={{
            ...row,
            flex: 1,
            minWidth: 0,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: "#ffffff1f",
            minHeight: 48,
            paddingHorizontal: 14,
            gap: 12,
            backgroundColor: "#080809",
          }}
        >
          <Tint icon={Search} color="#bbb" size={18} />
          <TextInput
            accessibilityLabel="Übungen durchsuchen"
            autoCorrect={false}
            autoCapitalize="none"
            maxLength={80}
            placeholder="Übung oder Skill"
            placeholderTextColor="#949494"
            value={query}
            onChangeText={changeQuery}
            style={{ flex: 1, minWidth: 0, paddingVertical: 0, color: "white", fontSize: 16 }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nur Favoriten"
          accessibilityState={{ selected: filterSelected, disabled: !favoritesReady }}
          disabled={!favoritesReady}
          onPress={() => setFavoritesOnly(!favoritesOnly)}
          style={({ pressed }) => ({
            ...center,
            width: 48,
            height: 48,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: filterSelected ? "#ffc53d" : "#ffffff1f",
            backgroundColor: filterSelected ? "#423317" : "#181818",
            opacity: !favoritesReady || pressed ? 0.6 : 1,
          })}
        >
          <Star
            size={20}
            color={filterSelected ? (light ? "#a35f00" : "#ffc53d") : light ? "#161616" : "#fff"}
            fill={filterSelected ? (light ? "#d98b00" : "#ffc53d") : "none"}
          />
        </Pressable>
      </View>
      {model.filtering && (
        <View style={{ ...row, justifyContent: "space-between", gap: 12, marginVertical: -8 }}>
          <Text accessibilityLiveRegion="polite" style={muted}>
            {model.hits} Treffer
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={clear}
            style={{ ...row, minHeight: 44, gap: 6 }}
          >
            <Tint icon={X} size={16} color="white" />
            <Text style={title}>Filter zurücksetzen</Text>
          </Pressable>
        </View>
      )}
      {!model.filtering && model.next && (
        <Hero
          exercise={model.next}
          tone={nativeExerciseStops(exerciseTurn(model.next.id), light)}
          best={data.bests?.[model.next.id] ?? null}
          last={model.last[model.next.id]}
          setsUnavailable={data.setsUnavailable}
          width={width}
          fontScale={fontScale}
          reduce={reduce}
          start={() => startExercise(model.next)}
        />
      )}
      {!model.standard.length && !model.filtering ? (
        <Text style={{ ...muted, textAlign: "center" }}>Keine Übungen verfügbar.</Text>
      ) : (
        model.hits === 0 && (
          <Text style={{ ...muted, textAlign: "center" }}>
            {favoritesOnly && favorites.length === 0
              ? "Noch keine Favoriten markiert. Tippe bei einer Übung auf den Stern."
              : "Keine passende Übung gefunden."}
          </Text>
        )
      )}
      {model.found.length > 0 && (
        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ ...title, fontSize: 18, lineHeight: 24 }}>
            {favoritesOnly ? "Favoriten" : "Alle Übungen"}
          </Text>
          {rows.map((items) => (
            <View
              key={items[0].id}
              style={{ flexDirection: "row", alignItems: "stretch", gap: 12 }}
            >
              {items.map((exercise) => (
                <Card
                  key={exercise.id}
                  exercise={exercise}
                  tone={nativeExerciseStops(exerciseTurn(exercise.id), light)}
                  best={data.bests === null ? null : (data.bests[exercise.id] ?? 0)}
                  last={model.last[exercise.id]}
                  favorite={favorites.includes(exercise.id)}
                  ready={favoritesReady}
                  reduce={reduce}
                  light={light}
                  toggle={() => toggleFavorite(exercise.id)}
                  start={() => startExercise(exercise)}
                />
              ))}
              {(width >= 520 || (rows.length === 1 && model.found.length === 1 && columns === 2)) &&
                Array.from({ length: columns - items.length }, (_, index) => (
                  <View key={"space" + index} style={{ flex: 1 }} />
                ))}
            </View>
          ))}
        </View>
      )}
      {model.skills.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ ...title, fontSize: 18 }}>
            Skills
          </Text>
          {model.skills.map(({ skill, pathId, pathName, step }) => (
            <Pressable
              key={skill.id}
              accessibilityRole="button"
              accessibilityLabel={`${skill.name}, ${pathName}, Stufe ${step}`}
              onPress={() => openPath(pathId)}
              style={({ pressed }) => ({
                ...card,
                minHeight: 56,
                borderRadius: 18,
                paddingHorizontal: 16,
                paddingVertical: 10,
                justifyContent: "center",
                ...press(pressed),
              })}
            >
              <Text style={title}>{skill.name}</Text>
              <Text style={muted}>
                {pathName}, Stufe {step}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      {!model.filtering && model.standard.length > 0 && (
        <View style={{ gap: 12 }}>
          <View style={{ ...row, justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <Text accessibilityRole="header" style={{ ...title, fontSize: 18 }}>
              Calisthenics
            </Text>
            <Text style={{ ...muted, fontVariant: ["tabular-nums"] }}>
              {model.mastered ?? "–"} von {model.steps} Skills
            </Text>
          </View>
          {model.paths.map((path) => (
            <Path
              key={path.id}
              path={path}
              light={light}
              reduce={reduce}
              open={() => openPath(path.id)}
            />
          ))}
        </View>
      )}
      {(data.setsUnavailable || data.bests === null) && (
        <Pressable
          accessibilityRole="button"
          onPress={retry}
          style={{ ...center, minHeight: 44, gap: 4 }}
        >
          <Text style={{ ...muted, textAlign: "center" }}>
            {data.setsUnavailable
              ? "Trainingsverlauf nicht vollständig geladen."
              : "Bestwerte nicht geladen."}
          </Text>
          <Text style={{ ...title, color: "#badcff" }}>Erneut versuchen</Text>
        </Pressable>
      )}
      <Text style={{ ...muted, fontSize: 12, textAlign: "center" }}>
        Favoriten auf diesem Gerät
      </Text>
    </View>
  );
}

function safely(current, action) {
  return Promise.resolve()
    .then(() => (current() ? action() : { data: null, error: true }))
    .catch(() => ({ data: null, error: true }));
}
// The exact same read fields as the Web exercise route, with an explicit owner guard.
export async function readNativeExerciseLibrary(client, uid, current) {
  if (!current()) return null;
  const [catalog, profile, history] = await Promise.all([
    safely(current, () =>
      client
        .from("exercises")
        .select("id,name,description,unit,detection_type")
        .order("sort_order"),
    ),
    safely(current, () =>
      client.from("profiles").select("personal_bests,best_count").eq("id", uid).maybeSingle(),
    ),
    safely(current, () =>
      client
        .from("workouts")
        .select("exercise_id,count,created_at")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .limit(60),
    ),
  ]);
  return current() ? nativeExerciseLibraryData(catalog, profile, history) : null;
}
export function NativeExerciseLibrary({
  uid,
  account,
  foreground,
  goPath,
  onSaved,
  pendingMuscleExercise,
}) {
  const [data, setData] = useState(null),
    [status, message] = useState("Übungen werden geladen …");
  const [reload, retry] = useState(0),
    [query, changeQuery] = useState(""),
    [only, setOnly] = useState(false);
  const [exercise, choose] = useState(null);
  const [favorites, saveFavorites, favoritesReady] = useLocal(
    "exercise.favorites." + uid,
    [],
    validExerciseFavorites,
  );
  const latestFavorites = useRef(favorites);
  latestFavorites.current = favorites;
  const current = () => account.owner === uid && account.current();
  useEffect(() => {
    if (!current()) return;
    const query = takeMuscleExerciseIntent(pendingMuscleExercise, account);
    if (query) {
      changeQuery(query);
      setOnly(false);
    }
  }, [uid, account.epoch, pendingMuscleExercise]);
  useEffect(() => {
    let alive = true;
    if (!current()) return;
    message("Übungen werden geladen …");
    readNativeExerciseLibrary(db, uid, () => alive && current())
      .then((next) => {
        if (next && alive && current()) {
          setData(next);
          message("");
        }
      })
      .catch(() => {
        if (alive && current()) {
          setData(null);
          message("Die Übungen konnten nicht geladen werden.");
        }
      });
    return () => {
      alive = false;
    };
  }, [uid, account, foreground, reload]);
  if (!current()) return null;
  return (
    <>
      <NativeExerciseLibraryView
        {...{ data, query, changeQuery, favorites, favoritesReady, status }}
        favoritesOnly={only}
        setFavoritesOnly={setOnly}
        retry={() => retry((n) => n + 1)}
        toggleFavorite={(id) => {
          if (!favoritesReady || !current()) return;
          const next = toggleNativeExerciseFavorite(latestFavorites.current, id);
          latestFavorites.current = next;
          saveFavorites(next);
        }}
        startExercise={(entry) => {
          if (current() && data?.exercises.includes(entry)) choose(entry);
        }}
        openPath={(path) => {
          if (current()) goPath(path);
        }}
      />
      {exercise && (
        <Workout
          uid={uid}
          exercise={exercise}
          close={() => choose(null)}
          saved={() => {
            if (current()) onSaved();
          }}
        />
      )}
    </>
  );
}

// Training group from TopNav.tsx. Measure actual labels after font scaling.
const trainingTabs = ["Training", "Programme", "Übungen", "Calisthenics", "Coach"];
export function TrainingTabs({ page, go, keyboardVisible }) {
  const { light } = useTheme();
  const bar = useRef(null);
  const positions = useRef({});
  const viewport = useRef(0);
  function centerActive() {
    const active = positions.current[page];
    if (!active || !viewport.current) return;
    const x = Math.max(0, active.x + (active.width - viewport.current) / 2);
    bar.current?.scrollTo({ x, animated: false });
  }
  useEffect(centerActive, [page, keyboardVisible]);
  if (!trainingTabs.includes(page) || keyboardVisible) return null;
  return (
    <View style={{ flexShrink: 0, backgroundColor: "#000" }}>
      <ScrollView
        horizontal
        ref={bar}
        accessibilityRole="tablist"
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 8 }}
        onLayout={(e) => {
          viewport.current = e.nativeEvent.layout.width;
          centerActive();
        }}
        onContentSizeChange={centerActive}
      >
        {trainingTabs.map((id) => {
          const active = id === page;
          const label = id === "Training" ? "Übersicht" : id;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active) go(id);
              }}
              onLayout={(e) => {
                positions.current[id] = e.nativeEvent.layout;
                if (active) centerActive();
              }}
              style={{
                minHeight: 44,
                borderRadius: 22,
                paddingHorizontal: 14,
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              {active && (
                <LinearGradient
                  originalColors
                  colors={nativeDockStops("Training", light)}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    borderBottomWidth: 2,
                    borderBottomColor: light ? "#245c92" : "#a4d9ff",
                    borderRadius: 22,
                  }}
                />
              )}
              <Text
                style={{ fontWeight: "700", fontSize: 13.6, color: active ? "#fafafa" : "#bbb" }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
