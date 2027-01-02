import { NativeQr } from "./NativeQr";
import { NativeQuickCapture } from "./NativeQuickCapture";
import { NativeCollections } from "./NativeCollections";
import { NativeShortcuts } from "./NativeShortcuts";
import { NativeFood } from "./NativeFood";
import { NativePrivacy } from "./NativePrivacy";
import { NativeBoss } from "./NativeBoss";
import { NativeArcade } from "./NativeArcade";
import { NativeToday } from "./NativeToday";
import { NativeSavedSearchTool } from "./NativeSavedSearch";
import { NativeMuscles } from "./NativeMuscles";
import { NativeStudy } from "./NativeStudy";
import { NativeWhiteboard } from "./NativeWhiteboard";
import { LibraryGlow, NativeToolPageHeader } from "./NativeSurfaceGlow";
import { NativeFreetime } from "./NativeFreetime";
import { NativePdf } from "./NativePdf";
import { NativeImageWorkshop } from "./NativeImageWorkshop";
import { NativeBody } from "./NativeBody";
import { NativeSleepFit } from "./NativeSleepFit";
import { NativeConnectionCheck } from "./NativeConnectionCheck";
import { NativeWorld } from "./NativeWorld";
import { NativeCapsule } from "./NativeCapsule";
import { NativeDiary } from "./NativeDiary";
import { NativePromptShelf } from "./NativePromptShelf";
import { WheelPanel, MetronomePanel } from "./NativeTrainingExtras";
import { ScorePanel } from "./NativeScorePanel";
import { NativeLifePanel } from "./NativeLifePanel";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Alert,
  Modal,
  KeyboardAvoidingView,
  Platform,
  useWindowDimensions,
} from "react-native";
import Search from "lucide-react-native/icons/search";
import Star from "lucide-react-native/icons/star";
import X from "lucide-react-native/icons/x";
import Left from "lucide-react-native/icons/chevron-left";
import Right from "lucide-react-native/icons/chevron-right";
import {
  View,
  Text,
  TextInput,
  Pressable,
  LinearGradient,
  ScrollView,
  SafeAreaView,
  Tint,
  useTheme,
} from "./Theme";
import { nativeToolColors, nativeDockStops } from "./app-icon-colors";
import { nativeToolIcons } from "./native-tool-icons";
import {
  nativeToolGroups,
  nativeTools,
  nativeTool,
  supportedTool,
  searchNativeTools,
  toggleToolFavorite,
  rememberNativeTool,
  validNativeToolPreferences,
} from "./native-tool-catalog";
import { StrengthPanel, PlatesPanel, WarmupPanel, ClipboardPanel } from "./NativeToolPanels";
import { ShoppingPanel, CountdownPanel, RecipePanel } from "./NativeDailyToolPanels";
import { GradesPanel, CardsPanel, RacePanel } from "./NativeSchoolToolPanels";
import { useLocal } from "./MarketBlocks";

const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const center = { alignItems: "center", justifyContent: "center" };
const heading = { color: "white", fontSize: 17, fontWeight: "700" };
const sub = { fontSize: 13, lineHeight: 18, color: "#bbb" };
const validFavorites = (value) => validNativeToolPreferences(value, 6);
const validRecent = (value) => validNativeToolPreferences(value, 4);

function Action({ label, Icon, press, selected = false, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={press}
      style={({ pressed }) => ({
        ...center,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: selected ? "#264260" : "transparent",
        opacity: disabled || pressed ? 0.5 : 1,
      })}
    >
      <Tint icon={Icon} size={22} color="white" />
    </Pressable>
  );
}
// The close control follows the Web dialog's own circular surface. Keep
// its real 44dp target, clip Android's focus/ripple highlight, and place it
// independently of long titles without changing the usable text column.
export function ToolDialogClose({ close, light, sheet }) {
  return (
    <Pressable
      originalColors
      accessibilityRole="button"
      accessibilityLabel="Werkzeug schließen"
      onPress={close}
      android_ripple={{ color: light ? "#00000018" : "#ffffff20", borderless: false, radius: 22 }}
      style={({ pressed }) => ({
        ...center,
        alignSelf: "flex-start",
        marginTop: sheet ? -12 : -14,
        marginRight: -10,
        width: 44,
        height: 44,
        borderRadius: 22,
        overflow: "hidden",
        backgroundColor: light ? "#e9e9ea" : "#080809",
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <X size={18} color={light ? "#4b4b4b" : "#bdbdbd"} strokeWidth={2} />
    </Pressable>
  );
}
function Picture({ tool, size, light }) {
  const tint = nativeToolColors(tool.turn, light),
    Icon = nativeToolIcons[tool.id];
  return (
    <LinearGradient
      originalColors
      colors={tint.icon}
      start={{ x: 0.24, y: 0 }}
      end={{ x: 0.76, y: 1 }}
      style={{
        ...center,
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderTopWidth: 1,
        borderTopColor: "#ffffff47",
      }}
    >
      <Icon color="#fff" size={size * 0.54} strokeWidth={1.9} />
    </LinearGradient>
  );
}
function Tile({
  tool,
  light,
  selected,
  editing,
  wide,
  recent = false,
  searching = false,
  open,
  toggle,
}) {
  const ready = supportedTool(tool.id),
    tint = nativeToolColors(tool.turn, light);
  const status =
    tool.status === "unavailable"
      ? "Noch nicht in Android verfügbar"
      : tool.status === "partial"
        ? "Teilfunktion verfügbar"
        : "";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={tool.label + (status ? ", " + status : "")}
      accessibilityState={{ disabled: !ready, selected: editing && selected }}
      disabled={!ready}
      onPress={() => (editing ? toggle(tool.id) : open(tool.id))}
      style={({ pressed }) => ({
        position: "relative",
        flex: 1,
        minWidth: 0,
        minHeight: recent || searching ? 64 : wide ? 72 : 104,
        flexDirection: wide ? "row" : "column",
        alignItems: wide ? "center" : "center",
        justifyContent: recent ? "center" : wide ? "flex-start" : "flex-start",
        gap: recent ? 0 : searching ? 10 : 8,
        padding: recent ? 8 : wide ? 12 : 10,
        paddingHorizontal: wide ? 12 : 4,
        borderRadius: 22,
        ...(recent ? {} : { backgroundColor: tint.tile }),
        borderWidth: editing && selected ? 1 : 0,
        borderColor: light ? "#161616" : "#fff",
        opacity: pressed ? 0.75 : ready ? 1 : 0.8,
      })}
      originalColors
    >
      <Picture tool={tool} size={recent ? 52 : searching ? 38 : 44} light={light} />
      {!recent && (
        <View
          style={{
            flex: wide ? 1 : undefined,
            minWidth: 0,
            alignItems: wide ? "flex-start" : "center",
            gap: 2,
          }}
        >
          <Text
            style={{
              ...heading,
              fontSize: wide ? 14 : 12,
              textAlign: wide ? "left" : "center",
            }}
          >
            {tool.label}
          </Text>
          {wide && <Text style={sub}>{tool.description}</Text>}
          {!!status && (
            <Text
              style={{
                ...sub,
                fontSize: wide ? 12 : 10,
                textAlign: wide ? "left" : "center",
              }}
            >
              {tool.status === "unavailable" ? "Noch nicht verfügbar" : "Teilfunktion"}
            </Text>
          )}
        </View>
      )}
      {wide && ready && !editing && <Tint icon={Right} color="#ccc" size={18} />}
      {editing && ready && (
        <View style={{ position: "absolute", top: 6, right: 6 }}>
          <Star
            size={16}
            color={selected ? "#ffc53d" : light ? "#161616" : "#fff"}
            fill={selected ? "#ffc53d" : "none"}
          />
        </View>
      )}
    </Pressable>
  );
}
function Shelf({
  label,
  tools,
  columns,
  light,
  editing,
  favorites,
  wide,
  recent,
  searching,
  open,
  toggle,
}) {
  const rows = [];
  for (let i = 0; i < tools.length; i += columns) rows.push(tools.slice(i, i + columns));
  if (!tools.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={heading}>
        {label}
      </Text>
      {rows.map((items) => (
        <View key={items[0].id} style={{ flexDirection: "row", alignItems: "stretch", gap: 8 }}>
          {items.map((tool) => (
            <Tile
              key={tool.id}
              {...{ tool, light, editing, wide, recent, searching, open, toggle }}
              selected={favorites.includes(tool.id)}
            />
          ))}
          {Array.from({ length: columns - items.length }, (_, i) => (
            <View key={"empty" + i} style={{ flex: 1 }} />
          ))}
        </View>
      ))}
    </View>
  );
}
export function ToolsCatalogView({
  query,
  change,
  editing,
  edit,
  favorites,
  recent,
  ready,
  open,
  toggle,
  back,
  error,
}) {
  const { width, fontScale = 1 } = useWindowDimensions(),
    { light } = useTheme();
  const [measured, setMeasured] = useState(0);
  const searchField = useRef(null);
  function clearSearch() {
    change("");
    searchField.current?.focus();
  }
  const contentWidth = measured || Math.min(width, 1152) - (width >= 640 ? 64 : 40);
  const searching = !!query.trim(),
    wide = searching || width >= 700 || fontScale > 1.35;
  const cols = wide
    ? width >= 700
      ? Math.max(1, Math.floor((contentWidth + 8) / ((searching ? 320 : 256) + 8)))
      : 1
    : Math.max(1, Math.floor((contentWidth + 8) / 116));
  const shared = {
    light,
    editing: editing && ready,
    favorites,
    wide,
    searching,
    open,
    toggle,
  };
  const recentTools = recent
    .filter((id) => !favorites.includes(id))
    .map(nativeTool)
    .filter((t) => t && supportedTool(t.id));
  const pinned = favorites.map(nativeTool).filter((t) => t && supportedTool(t.id));
  const matches = searchNativeTools(query);
  const matchIds = new Set(matches.map((tool) => tool.id));
  return (
    <View
      onLayout={(e) => setMeasured(e.nativeEvent.layout.width)}
      style={{ gap: 14, paddingBottom: 24 }}
    >
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Action label="Zur App-Bibliothek" Icon={Left} press={back} />
        <Text accessibilityRole="header" style={{ ...heading, fontSize: 20, lineHeight: 25 }}>
          Werkzeuge
        </Text>
        <Action
          label={editing ? "Werkzeugfavoriten fertig bearbeiten" : "Werkzeugfavoriten bearbeiten"}
          Icon={Star}
          selected={editing}
          press={() => edit(!editing)}
          disabled={!ready}
        />
      </View>
      <View
        style={{
          ...row,
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: 24,
          borderColor: "#ffffff24",
          borderWidth: 1,
          backgroundColor: "#242424",
        }}
      >
        <Tint icon={Search} size={18} color="#bbb" />
        <TextInput
          ref={searchField}
          accessibilityLabel="Werkzeuge filtern"
          placeholder="Werkzeug finden"
          maxLength={120}
          autoCorrect={false}
          value={query}
          onChangeText={change}
          placeholderTextColor="#949494"
          style={{ flex: 1, minWidth: 0, color: "white", fontSize: 16 }}
        />
        {!!query && <Action label="Suche löschen" Icon={X} press={clearSearch} />}
      </View>
      {searching ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ ...sub, fontSize: 13, paddingHorizontal: 12 }}
        >
          {matches.length} Treffer
        </Text>
      ) : (
        <Text style={{ ...sub, fontSize: 12, lineHeight: 16 }}>
          {nativeTools.length} Werkzeuge im Web-Katalog ·{" "}
          {nativeTools.filter((tool) => supportedTool(tool.id)).length} verfügbar / teilweise
        </Text>
      )}
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={sub}>
          {error}
        </Text>
      )}
      {editing && <Text style={sub}>{favorites.length} von 6 Favoriten · auf diesem Gerät</Text>}
      {searching ? (
        <View style={{ gap: 22 }}>
          {matches.length ? (
            nativeToolGroups.map((group) => (
              <Shelf
                key={group.id}
                label={group.label}
                tools={group.tools.filter((tool) => matchIds.has(tool.id))}
                columns={cols}
                {...shared}
              />
            ))
          ) : (
            <View style={{ paddingHorizontal: 8 }}>
              <Text style={sub}>Keine passenden Werkzeuge.</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Alle anzeigen"
                onPress={clearSearch}
                style={{ minHeight: 44, alignSelf: "flex-start", justifyContent: "center" }}
              >
                <Text style={{ ...sub, textDecorationLine: "underline" }}>Alle anzeigen</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: 22 }}>
          {!editing && (
            <>
              <Shelf label="Favoriten" tools={pinned} columns={cols} {...shared} />
              <Shelf
                label="Zuletzt verwendet"
                tools={recentTools}
                columns={4}
                {...shared}
                recent
                wide={false}
              />
            </>
          )}
          {nativeToolGroups.map((group) => (
            <Shelf
              key={group.id}
              label={group.label}
              tools={group.tools}
              columns={cols}
              {...shared}
            />
          ))}
        </View>
      )}
    </View>
  );
}
export function nativeToolDialogMaxHeight(height, measured, studio) {
  if (studio) return "100%";
  const available = Number.isFinite(measured) && measured > 0 ? Math.min(height, measured) : height;
  return Math.max(1, Math.min(available * 0.92, available - 32));
}
export function ToolModal({
  tool,
  uid,
  current,
  close,
  openMira,
  openCards,
  openExercises,
  openTool,
  openSettings,
}) {
  const { light } = useTheme(),
    { width, height } = useWindowDimensions();
  const [reduceMotion, reduce] = useState(true);
  const [measuredHeight, setMeasuredHeight] = useState(null);
  const [drawing, setDrawing] = useState(false);
  const boardExitGuard = useRef(null);
  const boardExitPrompt = useRef(null);
  useEffect(() => {
    let active = true;
    let eventReceived = false;
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => {
      eventReceived = true;
      if (active) reduce(v);
    });
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (active && !eventReceived) reduce(v);
      })
      .catch(() => {});
    return () => {
      active = false;
      eventReceived = true;
      subscription?.remove();
    };
  }, []);
  const tone = nativeToolColors(tool.dialogTurn ?? tool.turn, light),
    Icon = nativeToolIcons[tool.id],
    studio =
      tool.id === "qr" ||
      tool.id === "capture" ||
      tool.id === "collections" ||
      tool.id === "shortcuts" ||
      tool.id === "today" ||
      tool.id === "privacy" ||
      tool.id === "study" ||
      tool.id === "board" ||
      tool.id === "image" ||
      tool.id === "pdf" ||
      tool.id === "clip" ||
      tool.id === "recipes" ||
      tool.id === "score" ||
      tool.id === "prompts" ||
      tool.id === "travel" ||
      tool.id === "inbox" ||
      tool.id === "check",
    sheet = !studio && width < 640,
    boardPage = tool.id === "board";
  function requestClose() {
    if (!boardPage) return close();
    if (!current() || boardExitPrompt.current) return;
    const state = boardExitGuard.current?.();
    if (state === "clean") return close();
    if (state !== "draft") return;
    const token = {};
    boardExitPrompt.current = token;
    const dismiss = () => {
      if (boardExitPrompt.current === token) boardExitPrompt.current = null;
    };
    Alert.alert(
      "Ungespeicherte Skizze",
      "Möchtest du deinen Entwurf verwerfen? Gespeicherte Skizzen bleiben erhalten.",
      [
        { text: "Weiterarbeiten", style: "cancel", onPress: dismiss },
        {
          text: "Entwurf verwerfen",
          style: "destructive",
          onPress: () => {
            if (boardExitPrompt.current !== token) return;
            dismiss();
            if (current() && boardExitGuard.current?.() === "draft") close();
          },
        },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
  }
  // Closing a full tool unmounts its private editor. The board explicitly
  // protects unsaved work before doing so; account changes still revoke the lease.
  return (
    <Modal
      visible
      animationType={reduceMotion ? "none" : "fade"}
      transparent={!studio}
      onRequestClose={requestClose}
    >
      <SafeAreaView style={{ flex: 1, backgroundColor: studio ? "#000" : "#00000099" }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          onLayout={(event) => {
            const next = Math.round(event.nativeEvent.layout.height);
            if (Number.isFinite(next) && next > 0)
              setMeasuredHeight((previous) => (previous === next ? previous : next));
          }}
          style={{
            flex: 1,
            ...center,
            justifyContent: sheet ? "flex-end" : "center",
            padding: studio || sheet ? 0 : 12,
          }}
        >
          <View
            accessibilityViewIsModal
            style={{
              width: "100%",
              maxWidth: studio ? 1152 : 480,
              maxHeight: nativeToolDialogMaxHeight(height, measuredHeight, studio),
              flexShrink: 1,
              borderRadius: studio ? 0 : 26,
              ...(sheet ? { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 } : {}),
              backgroundColor: boardPage ? "#000" : "#181818",
              ...(boardPage ? { flex: 1 } : {}),
              overflow: "hidden",
            }}
          >
            {boardPage && <LibraryGlow />}
            {sheet && (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no"
                style={{
                  height: 4,
                  width: 38,
                  borderRadius: 2,
                  backgroundColor: "#ffffff38",
                  alignSelf: "center",
                  marginTop: 9,
                }}
              />
            )}
            {boardPage ? (
              <NativeToolPageHeader
                label={tool.label}
                colors={nativeToolColors(tool.turn, light).icon}
                Icon={Icon}
                close={requestClose}
              />
            ) : (
              <View
                style={{
                  ...row,
                  gap: 14,
                  paddingTop: sheet ? 12 : 24,
                  paddingHorizontal: 20,
                  paddingBottom: 14,
                }}
              >
                <View
                  originalColors
                  style={{
                    ...center,
                    width: 46,
                    height: 46,
                    borderRadius: 16,
                    backgroundColor: tone.soft,
                  }}
                >
                  <Icon size={24} color={tone.ink} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    accessibilityRole="header"
                    style={{ ...heading, fontSize: 20, lineHeight: 25 }}
                  >
                    {tool.label}
                  </Text>
                  <Text style={{ ...sub, fontSize: 14, lineHeight: 21, marginTop: 2 }}>
                    {tool.description}
                  </Text>
                </View>
                <ToolDialogClose {...{ close, light, sheet }} />
              </View>
            )}
            <ScrollView
              keyboardShouldPersistTaps="handled"
              scrollEnabled={!drawing}
              contentContainerStyle={{
                paddingHorizontal: boardPage ? 16 : 20,
                paddingTop: 8,
                paddingBottom: 24,
                gap: 18,
              }}
            >
              {tool.id === "max" && <StrengthPanel tone={tone} />}
              {tool.id === "search" && <NativeSavedSearchTool {...{ uid, current, openTool }} />}
              {tool.id === "capture" && (
                <NativeQuickCapture {...{ tone, uid, current, openTool }} />
              )}
              {tool.id === "collections" && (
                <NativeCollections {...{ tone, uid, current, openTool }} />
              )}
              {tool.id === "today" && <NativeToday {...{ tone, uid, current, openTool }} />}
              {tool.id === "privacy" && <NativePrivacy {...{ tone, uid, current, openSettings }} />}
              {tool.id === "shortcuts" && (
                <NativeShortcuts {...{ tone, uid, current, openTool, openMira }} />
              )}
              {tool.id === "sleepfit" && <NativeSleepFit {...{ tone, uid, current }} />}
              {tool.id === "muscles" && (
                <NativeMuscles {...{ tone, uid, current, openExercises }} />
              )}
              {tool.id === "food" && <NativeFood {...{ tone, uid, current }} />}
              {tool.id === "body" && <NativeBody {...{ tone, uid, current }} />}
              {tool.id === "boss" && <NativeBoss {...{ tone, uid, current }} />}
              {(tool.id === "arcade" || tool.id === "duel") && (
                <NativeArcade {...{ tone, uid, current }} duel={tool.id === "duel"} />
              )}
              {tool.id === "plates" && <PlatesPanel {...{ tone, uid, current }} />}
              {tool.id === "warmup" && <WarmupPanel {...{ tone, current }} />}
              {tool.id === "clip" && <ClipboardPanel {...{ tone, current }} />}
              {tool.id === "qr" && <NativeQr {...{ tone, uid, current }} />}
              {tool.id === "image" && <NativeImageWorkshop {...{ tone, uid, current }} />}
              {tool.id === "pdf" && <NativePdf {...{ tone, uid, current }} />}
              {tool.id === "freetime" && <NativeFreetime {...{ tone, uid, current }} />}
              {tool.id === "study" && <NativeStudy {...{ tone, uid, current, openCards }} />}
              {tool.id === "board" && (
                <NativeWhiteboard
                  {...{ tone, uid, current }}
                  onDrawing={setDrawing}
                  exitGuard={boardExitGuard}
                />
              )}
              {tool.id === "check" && <NativeConnectionCheck {...{ tone, current }} />}
              {tool.id === "shopping" && <ShoppingPanel {...{ tone, uid, current }} />}
              {tool.id === "countdown" && <CountdownPanel {...{ tone, uid, current }} />}
              {tool.id === "recipes" && <RecipePanel {...{ tone, uid, current }} />}
              {tool.id === "grades" && <GradesPanel {...{ tone, uid, current }} />}
              {tool.id === "cards" && <CardsPanel {...{ tone, uid, current }} />}
              {tool.id === "wheel" && (
                <WheelPanel {...{ tone, uid, current, reduceMotion, close }} />
              )}
              {tool.id === "metronome" && <MetronomePanel {...{ tone, uid, current }} />}
              {tool.id === "race" && <RacePanel {...{ tone, uid, current }} />}
              {tool.id === "score" && <ScorePanel {...{ tone, uid, current }} />}
              {tool.id === "life" && <NativeLifePanel {...{ tone, uid, current }} />}
              {tool.id === "world" && <NativeWorld {...{ tone, uid, current }} />}
              {tool.id === "prompts" && <NativePromptShelf {...{ tone, uid, current, openMira }} />}
              {tool.id === "travel" && <NativePromptShelf travel {...{ tone, uid, current }} />}
              {tool.id === "inbox" && <NativePromptShelf inbox {...{ tone, uid, current }} />}
              {tool.id === "diary" && <NativeDiary {...{ tone, uid, current }} />}
              {tool.id === "capsule" && <NativeCapsule {...{ tone, uid, current }} />}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
// Mirrors the Web TopNav context on /tools and /marketplace. The library itself
// does not show a second segment. Navigation is local and route/account scoped.
const workspaceTabs = ["Werkzeuge", "Apps", "Marketplace"];
export function NativeWorkspaceTabs({ page, go, current, keyboardVisible }) {
  const { light } = useTheme();
  if (!["Werkzeuge", "Marketplace"].includes(page) || keyboardVisible || !current()) return null;
  return (
    <View
      style={{
        flexShrink: 0,
        backgroundColor: "#000",
        paddingHorizontal: 10,
        paddingTop: 4,
      }}
    >
      <View accessibilityRole="tablist" style={{ flexDirection: "row", alignItems: "stretch" }}>
        {workspaceTabs.map((id) => {
          const selected = id === page;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityLabel={id}
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected && current()) go(id);
              }}
              style={{
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                borderRadius: 22,
                overflow: "hidden",
                justifyContent: "center",
                alignItems: "center",
                paddingHorizontal: 4,
                paddingVertical: 6,
              }}
            >
              {selected && (
                <LinearGradient
                  originalColors
                  colors={nativeDockStops(page, light)}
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
                originalColors={selected}
                style={{
                  textAlign: "center",
                  fontSize: 13.6,
                  fontWeight: "700",
                  color: selected ? "#fafafa" : "#bbb",
                }}
              >
                {id}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// A board owns its exit lease, including the requested destination. The
// native alert can finish later; only the still-current editor may continue.
export function createBoardNavigation({ current, state, close, open, alert }) {
  let prompt = null;
  function leave(after = () => {}) {
    if (!current() || prompt) return;
    const value = state();
    const finish = () => {
      if (!current()) return;
      close();
      after();
    };
    if (value === "clean") return finish();
    if (value !== "draft") return;
    const token = {};
    prompt = token;
    const dismiss = () => {
      if (prompt === token) prompt = null;
    };
    alert(
      "Ungespeicherte Skizze",
      "Möchtest du deinen Entwurf verwerfen? Gespeicherte Skizzen bleiben erhalten.",
      [
        { text: "Weiterarbeiten", style: "cancel", onPress: dismiss },
        {
          text: "Entwurf verwerfen",
          style: "destructive",
          onPress: () => {
            if (prompt !== token) return;
            dismiss();
            if (current() && state() === "draft") finish();
          },
        },
      ],
      { cancelable: true, onDismiss: dismiss },
    );
  }
  return {
    leave,
    openTool(id) {
      if (id !== "board" && supportedTool(id)) leave(() => open(id));
    },
  };
}

export function NativeToolsApp({
  uid,
  account,
  routeCurrent,
  back,
  openUniverse,
  openSpaces,
  openSettings,
  openExercises,
  pendingTool,
  openMira,
  boardNavigation,
  onBoardOpen,
  onBoardDrawing,
}) {
  const { light } = useTheme();
  const { width } = useWindowDimensions();
  const [query, change] = useState(""),
    [editing, edit] = useState(false),
    [selected, select] = useState(null),
    [error, setError] = useState("");
  const [favorites, saveFavorites, favReady] = useLocal(
    "tools.favorites." + uid,
    [],
    validFavorites,
  );
  const [recent, saveRecent, recentReady] = useLocal("tools.recent." + uid, [], validRecent);
  const chosen = useRef(null);
  const generation = useRef(0);
  const exitGuard = useRef(null);
  const boardLease = useRef(null);
  function clearBoard() {
    if (boardNavigation && boardLease.current && boardNavigation.current === boardLease.current) {
      boardNavigation.current = null;
      onBoardDrawing?.(false);
    }
    boardLease.current = null;
    exitGuard.current = null;
  }
  const latestFavorites = useRef(favorites);
  const latestRecent = useRef(recent);
  latestFavorites.current = favorites;
  latestRecent.current = recent;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearBoard();
      chosen.current = null;
      generation.current++;
    };
  }, []);
  const current = () =>
    mounted.current && account.owner === uid && account.current() && routeCurrent();
  function open(id) {
    if (!current() || !supportedTool(id)) return;
    if (boardLease.current) return boardLease.current.openTool(id);
    if (id === "universe") openUniverse();
    else if (id === "spaces") openSpaces();
    else {
      const lease = { id, epoch: ++generation.current };
      chosen.current = lease;
      if (id === "board" && boardNavigation) {
        const board = createBoardNavigation({
          current: () =>
            current() && chosen.current === lease && generation.current === lease.epoch,
          state: () => exitGuard.current?.(),
          close,
          open,
          alert: (...args) => Alert.alert(...args),
        });
        boardLease.current = board;
        boardNavigation.current = board;
        onBoardOpen?.();
      }
      select(lease);
    }
    if (recentReady) {
      const next = rememberNativeTool(latestRecent.current, id);
      latestRecent.current = next;
      saveRecent(next);
    }
  }
  function close() {
    clearBoard();
    chosen.current = null;
    generation.current++;
    select(null);
  }
  function toggle(id) {
    if (!current() || !favReady || !supportedTool(id)) return;
    const prior = latestFavorites.current;
    const next = toggleToolFavorite(prior, id);
    if (next === prior) {
      setError("Bis zu sechs Favoriten sind möglich.");
      return;
    }
    setError("");
    latestFavorites.current = next;
    saveFavorites(next);
  }
  useEffect(() => {
    if (!pendingTool?.current || !current()) return;
    const id = pendingTool.current;
    pendingTool.current = null;
    open(id);
  }, [pendingTool]);
  const tool = nativeTool(selected?.id);
  if (!current()) return null;
  if (tool?.id === "board" && boardNavigation) {
    const active = () =>
      current() && chosen.current === selected && generation.current === selected.epoch;
    return (
      <View
        style={{ marginHorizontal: width >= 640 ? -32 : -20, marginTop: -12, paddingBottom: 24 }}
      >
        <NativeToolPageHeader
          label={tool.label}
          colors={nativeToolColors(tool.turn, light).icon}
          Icon={nativeToolIcons.board}
          close={() => {
            if (active()) boardLease.current?.leave();
          }}
        />
        <View style={{ paddingTop: 8, paddingHorizontal: 16 }}>
          <NativeWhiteboard
            uid={uid}
            tone={nativeToolColors(tool.dialogTurn ?? tool.turn, light)}
            current={active}
            exitGuard={exitGuard}
            onDrawing={(drawing) => {
              if (active()) onBoardDrawing?.(drawing);
            }}
          />
        </View>
      </View>
    );
  }
  return (
    <>
      <ToolsCatalogView
        {...{
          query,
          change,
          editing,
          edit,
          favorites,
          recent,
          open,
          toggle,
          error,
        }}
        ready={favReady}
        back={() => {
          if (current()) back();
        }}
      />
      {tool && supportedTool(tool.id) && (
        <ToolModal
          key={uid + ":" + account.epoch + ":" + tool.id + ":" + selected.epoch}
          {...{ tool, uid, close }}
          openTool={(id) => {
            if (current() && chosen.current === selected && generation.current === selected.epoch)
              open(id);
          }}
          openSettings={
            typeof openSettings === "function"
              ? (id) => {
                  if (
                    current() &&
                    chosen.current === selected &&
                    generation.current === selected.epoch &&
                    (id === "privacy" || id === "security")
                  )
                    openSettings(id);
                }
              : undefined
          }
          openExercises={
            typeof openExercises === "function"
              ? (id) => {
                  if (
                    current() &&
                    chosen.current === selected &&
                    generation.current === selected.epoch
                  )
                    openExercises(id);
                }
              : undefined
          }
          openCards={() => {
            if (current() && chosen.current === selected && generation.current === selected.epoch)
              open("cards");
          }}
          current={() =>
            current() && chosen.current === selected && generation.current === selected.epoch
          }
          openMira={
            typeof openMira === "function"
              ? (text) => {
                  const source = {
                    owner: uid,
                    epoch: account.epoch,
                    current: () =>
                      current() &&
                      chosen.current === selected &&
                      generation.current === selected.epoch,
                  };
                  if (!source.current()) return "stale";
                  const result = openMira(text, source);
                  if (result === "ready") close();
                  return result;
                }
              : undefined
          }
        />
      )}
    </>
  );
}
