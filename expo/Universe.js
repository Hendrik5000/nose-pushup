import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  PanResponder,
  Alert,
  useWindowDimensions,
  AccessibilityInfo,
} from "react-native";
import Svg, { Defs, RadialGradient, Stop, Circle, Rect, Polygon } from "react-native-svg";
import { PLANETS, FRIEND_ORBIT, MAX_FRIENDS, TILT, placeOf, frontTurn } from "./universe";
import { friends, startConversation } from "./nexus-data";
import { db } from "./client";
import { dockIcons } from "./Library";
const colors = {
  training: "#288754",
  games: "#8d42c5",
  nexus: "#188a98",
  health: "#3f70c7",
  dashboard: "#534fbc",
  marketplace: "#bf533a",
  mira: "#252960",
};
const center = { justifyContent: "center", alignItems: "center" };
export function Universe({ uid, visit, dm, level, feedback }) {
  const { width, height } = useWindowDimensions();
  const w = Math.min(width - 72, 648),
    h = Math.min(w * 1.2, height * 0.58);
  const [angle, turn] = useState(24),
    [tilt, pitch] = useState(TILT.first),
    [selected, select] = useState(null),
    [contacts, list] = useState([]),
    [opening, wait] = useState(false);
  const live = useRef(true),
    drag = useRef(),
    frame = useRef(),
    reduced = useRef(false);
  useEffect(() => {
    live.current = true;
    friends(db, uid)
      .then((data) => {
        if (live.current) list(data.slice(0, MAX_FRIENDS));
      })
      .catch(() => {});
    AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduced.current = v));
    return () => {
      live.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, [uid]);
  const bodies = [
    ...PLANETS.filter((p) => dockIcons[p.name]),
    ...contacts.map((f, i) => ({
      id: f.id,
      name: f.display_name || "Freund",
      friend: true,
      at: 15 + (360 * i) / contacts.length,
      orbit: FRIEND_ORBIT,
      size: 0.85,
    })),
  ];
  const chosen = bodies.find((p) => p.id === selected);
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, s) => Math.hypot(s.dx, s.dy) >= 7,
    onPanResponderGrant: () => {
      cancelAnimationFrame(frame.current);
      drag.current = { angle, tilt };
    },
    onPanResponderMove: (_, s) => {
      turn(drag.current.angle - s.dx * 0.5);
      pitch(Math.min(TILT.max, Math.max(TILT.min, drag.current.tilt + s.dy * 0.3)));
    },
    onPanResponderTerminationRequest: () => false,
  });
  async function open(p) {
    if (opening) return;
    if (!p.friend) return visit(p.name);
    wait(true);
    try {
      const peer = await startConversation(db, uid, contacts, [p.id], null);
      if (live.current) dm(peer);
    } catch {
      if (live.current) {
        wait(false);
        Alert.alert("Chat konnte nicht geöffnet werden.");
      }
    }
  }
  function choose(p) {
    if (opening) return;
    feedback.tap();
    if (selected === p.id) return open(p);
    select(p.id);
    cancelAnimationFrame(frame.current);
    const delta = ((((frontTurn(p.at) - angle) % 360) + 540) % 360) - 180;
    const start = Date.now();
    function step() {
      const t = reduced.current ? 1 : Math.min(1, (Date.now() - start) / 380);
      turn(angle + delta * (1 - (1 - t) ** 3));
      if (t < 1) frame.current = requestAnimationFrame(step);
    }
    step();
  }
  const xy = (orbit, at, rotation) => {
    const p = placeOf(orbit, at, rotation, tilt);
    return { ...p, x: w * (0.5 + p.x * 0.43), y: h * (0.5 + p.y * 0.43) };
  };
  return (
    <View style={{ gap: 14 }}>
      <View
        {...pan.panHandlers}
        style={{
          width: w,
          height: h,
          borderRadius: 28,
          overflow: "hidden",
          alignSelf: "center",
          backgroundColor: "#05050f",
        }}
      >
        <Svg width={w} height={h} style={{ position: "absolute" }}>
          <Defs>
            <RadialGradient id="space">
              <Stop offset="0" stopColor="#2a2466" />
              <Stop offset=".55" stopColor="#0c0b26" />
              <Stop offset="1" stopColor="#05050f" />
            </RadialGradient>
            <RadialGradient id="sun" cx="38%" cy="32%">
              <Stop offset="0" stopColor="#fff6cf" />
              <Stop offset=".45" stopColor="#ffc93d" />
              <Stop offset="1" stopColor="#ff8a1f" />
            </RadialGradient>
          </Defs>
          <Rect width={w} height={h} fill="url(#space)" />
          {[
            [97, 83, 0.18, 0.22],
            [61, 71, 0.7, 0.6],
          ].map(([dx, dy, x, y], k) =>
            Array.from({ length: Math.ceil(w / dx) * Math.ceil(h / dy) }, (_, i) => (
              <Circle
                key={k + "-" + i}
                cx={((i % Math.ceil(w / dx)) + x) * dx}
                cy={(Math.floor(i / Math.ceil(w / dx)) + y) * dy}
                r={1.1}
                fill="white"
                opacity={k ? 0.7 : 1}
              />
            )),
          )}
          {Array.from({ length: contacts.length ? 4 : 3 }, (_, i) => (
            <Polygon
              key={i}
              points={Array.from({ length: 48 }, (_, j) => {
                const p = xy(i, j * 7.5, 0);
                return p.x + "," + p.y;
              }).join(" ")}
              fill="none"
              stroke="#ffffff38"
            />
          ))}
          <Circle cx={w / 2} cy={h / 2} r={21} fill="url(#sun)" />
        </Svg>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: w / 2 - 21,
            top: h / 2 - 21,
            width: 42,
            height: 42,
            ...center,
          }}
        >
          <Text style={{ fontWeight: "800", fontSize: 18, color: "#3b1d00" }}>{level ?? ""}</Text>
        </View>
        {bodies.map((p) => {
          const { x, y, near, zoom } = xy(p.orbit, p.at, angle),
            Icon = dockIcons[p.name],
            active = selected === p.id;
          return (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={p.name}
              accessibilityState={{ selected: active }}
              android_disableSound={!feedback.sound}
              onPress={() => choose(p)}
              style={{
                position: "absolute",
                left: x - 24,
                top: y - 24,
                zIndex: Math.round(50 + near * 40),
                width: 48,
                height: 48,
                ...center,
              }}
            >
              <View
                style={{
                  ...center,
                  width: 33,
                  height: 33,
                  borderRadius: 18,
                  backgroundColor: colors[p.id] || "#70589c",
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? "white" : p.id === "mira" ? "#8fa2ff" : "#ffffff55",
                  transform: [{ scale: p.size * zoom ** 1.6 }],
                }}
              >
                {p.friend ? (
                  <Text style={{ color: "white", fontWeight: "800" }}>{Array.from(p.name)[0]}</Text>
                ) : (
                  <Icon size={17} color="white" />
                )}
                {near < -0.12 && (
                  <View
                    style={{
                      position: "absolute",
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: "#0006",
                    }}
                  />
                )}
              </View>
              <Text
                numberOfLines={1}
                style={{
                  position: "absolute",
                  top: 42,
                  width: 86,
                  fontSize: 10,
                  textAlign: "center",
                  color: "white",
                  fontWeight: "600",
                  textShadowColor: "black",
                  textShadowRadius: 3,
                }}
              >
                {p.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View
        accessibilityRole="adjustable"
        accessibilityLabel="Universum drehen"
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          turn(angle + (e.nativeEvent.actionName === "increment" ? 15 : -15))
        }
        onStartShouldSetResponder={() => true}
        onResponderGrant={(e) => {
          cancelAnimationFrame(frame.current);
          turn((359 * e.nativeEvent.locationX) / w);
        }}
        onResponderMove={(e) =>
          turn(Math.min(359, Math.max(0, (359 * e.nativeEvent.locationX) / w)))
        }
        style={{ height: 32, width: w, alignSelf: "center", justifyContent: "center" }}
      >
        <View
          pointerEvents="none"
          style={{ height: 4, backgroundColor: "#706488", borderRadius: 3 }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: 18,
            height: 18,
            borderRadius: 10,
            backgroundColor: "#bebaff",
            left: ((((angle % 360) + 360) % 360) / 360) * (w - 18),
          }}
        />
      </View>
      <Text style={{ color: "#c8c9de", fontSize: 14 }}>
        {chosen
          ? chosen.friend
            ? "Ein Freund auf deiner äußeren Bahn."
            : chosen.name
          : "Zieh zum Drehen und tippe einen Planeten an. In der Mitte steht dein Level."}
      </Text>
      {chosen && (
        <Pressable
          disabled={opening}
          onPress={() => open(chosen)}
          style={{ padding: 14, backgroundColor: "#c6c1ff", borderRadius: 22 }}
        >
          <Text style={{ textAlign: "center", fontWeight: "700", color: "#10101e" }}>
            {opening
              ? "Chat wird geöffnet …"
              : chosen.name + (chosen.friend ? " schreiben" : " öffnen")}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
