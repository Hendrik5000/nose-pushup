import React, { useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import {
  AVATARS,
  CLASSES,
  MISSIONS,
  UPGRADES,
  WEAPONS,
  advice,
  aim,
  createRun,
  createSession,
  discharge,
  pause,
  purchase,
  rank,
  step,
  tryHack,
} from "./neon-starfighter.mjs";

const fg = "#f5f5f5",
  muted = "#b7b7b7",
  panel = "#181818",
  control = "#282828",
  cyan = "#67e8f9",
  gold = "#fbbf24";
const center = { alignItems: "center", justifyContent: "center" };
const row = { flexDirection: "row", alignItems: "center", gap: 8 };
const labels = ["Status", "Arsenal", "Missionen", "Profil", "KI-Kern"];
const fmt = (n) => String(n).padStart(2, "0");
function Txt({ children, style, ...rest }) {
  return (
    <Text {...rest} style={[{ color: fg, fontSize: 14 }, style]}>
      {children}
    </Text>
  );
}
function Btn({ children, onPress, selected, primary, disabled, style, label }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        {
          minHeight: 44,
          borderRadius: 999,
          backgroundColor: primary ? fg : control,
          paddingHorizontal: 14,
          ...center,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <Txt
        style={{
          fontWeight: "700",
          color: primary ? "#000" : fg,
          textAlign: "center",
        }}
      >
        {children}
      </Txt>
    </Pressable>
  );
}
function Card({ name, desc, price, selected, onPress, done }) {
  const inner = (
    <>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontWeight: "700" }}>{name}</Txt>
        <Txt style={{ color: muted, fontSize: 13, marginTop: 3 }}>{desc}</Txt>
      </View>
      <Txt style={{ color: selected ? cyan : gold, fontWeight: "700" }}>
        {price}
      </Txt>
    </>
  );
  const style = {
    ...row,
    padding: 12,
    borderRadius: 14,
    backgroundColor: selected ? control : panel,
    borderWidth: 1,
    borderColor: selected ? muted : panel,
    opacity: done ? 0.6 : 1,
  };
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={style}
    >
      {inner}
    </Pressable>
  ) : (
    <View style={style}>{inner}</View>
  );
}
function Stage({ g, w, h }) {
  const scale = (p) => [p.x * w, p.y * h],
    [px, py] = scale(g.ship),
    pw = w * 0.055,
    ph = h * 0.05;
  const r = Math.min(w, h) * 0.22,
    cx = w / 2,
    cy = h / 2;
  const arc = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const hack = g.hack,
    a = hack && arc(hack.start),
    b = hack && arc(hack.start + hack.span);
  return (
    <Svg width={w} height={h} pointerEvents="none">
      <Defs>
        <RadialGradient id="space" cx="50%" cy="10%" rx="80%" ry="90%">
          <Stop offset="0" stopColor="#19285a" />
          <Stop offset=".65" stopColor="#0b1025" />
          <Stop offset="1" stopColor="#070b18" />
        </RadialGradient>
      </Defs>
      <Rect width={w} height={h} fill="url(#space)" />
      {Array.from({ length: Math.floor(w / 42) + 1 }, (_, i) => (
        <Line
          key={"vx" + i}
          x1={i * 42}
          y1={0}
          x2={i * 42}
          y2={h}
          stroke="#ffffff"
          opacity={0.025}
        />
      ))}
      {Array.from({ length: Math.floor(h / 42) + 1 }, (_, i) => (
        <Line
          key={"hy" + i}
          x1={0}
          y1={i * 42}
          x2={w}
          y2={i * 42}
          stroke="#fff"
          opacity={0.025}
        />
      ))}
      {g.stars.map((s, i) => (
        <Rect
          key={i}
          x={s.x * w}
          y={s.y * h}
          width={s.size}
          height={s.size}
          fill="#e9f2ff"
          opacity={s.a}
        />
      ))}
      {hack ? (
        <G>
          <SvgText
            x={cx}
            y={cy - r - 34}
            textAnchor="middle"
            fill={hack.done ? "#34d399" : "#a78bfa"}
            fontSize={16}
            fontWeight="bold"
          >
            {hack.done ? "ZUGRIFF GEWÄHRT" : "SEKTOR-HACK"}
          </SvgText>
          <SvgText
            x={cx}
            y={cy - r - 14}
            textAnchor="middle"
            fill="#a7b6d5"
            fontSize={12}
          >
            Tippe, wenn die Nadel im grünen Sektor ist
          </SvgText>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#ffffff20"
            strokeWidth={12}
          />
          <Path
            d={"M" + a.join(" ") + " A" + r + " " + r + " 0 0 1 " + b.join(" ")}
            fill="none"
            stroke="#34d399"
            strokeWidth={14}
          />
          <Line
            x1={cx}
            y1={cy}
            x2={cx + (r + 14) * Math.cos(hack.angle)}
            y2={cy + (r + 14) * Math.sin(hack.angle)}
            stroke="#e9f2ff"
            strokeWidth={3}
          />
          <Circle cx={cx} cy={cy} r={26} fill="#070b18" />
          <SvgText
            x={cx}
            y={cy + 5}
            textAnchor="middle"
            fill="#e9f2ff"
            fontSize={14}
            fontWeight="bold"
          >
            {Math.ceil(Math.max(0, hack.time) / 60)}s
          </SvgText>
        </G>
      ) : (
        <>
          {g.powerups.map((p, i) => (
            <G key={i} x={p.x * w} y={p.y * h}>
              <Rect
                x={-8}
                y={-8}
                width={16}
                height={16}
                rotation={p.t * 28.6}
                stroke={p.kind === "triple" ? "#38bdf8" : "#34d399"}
                strokeWidth={2}
                fill="none"
              />
              <SvgText fill="#fff" textAnchor="middle" fontSize={9} y={3}>
                {p.kind === "triple" ? "3X" : "✚"}
              </SvgText>
            </G>
          ))}
          {g.shots.map((p, i) => (
            <Rect
              key={i}
              x={p.x * w - 2}
              y={p.y * h}
              width={p.rail ? 3 : 4}
              height={p.rail ? 22 : 14}
              fill={p.rail ? "#7dd3fc" : "#fef08a"}
            />
          ))}
          {g.hostile.map((p, i) =>
            p.sphere ? (
              <Circle
                key={i}
                r={7}
                cx={p.x * w}
                cy={p.y * h}
                stroke="#fb7185"
                fill="none"
                strokeWidth={2}
              />
            ) : (
              <Rect
                key={i}
                x={p.x * w - 1.5}
                y={p.y * h}
                width={3}
                height={12}
                fill="#fb7185"
              />
            ),
          )}
          {g.boss && (
            <G x={g.boss.x * w} y={g.boss.y * h}>
              <Path
                d={
                  "M " +
                  -w * 0.11 +
                  " 0 A " +
                  w * 0.11 +
                  " " +
                  w * 0.11 +
                  " 0 0 1 " +
                  w * 0.11 +
                  " 0 L " +
                  w * 0.11 +
                  " " +
                  h * 0.045 +
                  " L " +
                  -w * 0.11 +
                  " " +
                  h * 0.045 +
                  " Z"
                }
                fill="none"
                stroke="#fb7185"
                strokeWidth={2}
              />
              <Rect
                x={-w * 0.11}
                y={-h * 0.05}
                width={w * 0.22}
                height={4}
                fill="#ffffff22"
              />
              <Rect
                x={-w * 0.11}
                y={-h * 0.05}
                width={w * 0.22 * Math.max(0, g.boss.hp / g.boss.maxHp)}
                height={4}
                fill="#fb7185"
              />
            </G>
          )}
          {g.enemies.map((e, i) => (
            <G key={i} x={e.x * w} y={e.y * h}>
              <Ellipse
                rx={e.elite ? 13 : 11}
                ry={e.elite ? 15 : 13}
                fill={e.elite ? gold : "#e879f9"}
              />
              <Ellipse
                cx={-12}
                cy={-3}
                rx={9 + Math.sin(e.t) * 3}
                ry={5}
                rotation={-23}
                fill={e.elite ? "#fef08a" : "#f5d0fe"}
              />
              <Ellipse
                cx={12}
                cy={-3}
                rx={9 + Math.sin(e.t) * 3}
                ry={5}
                rotation={23}
                fill={e.elite ? "#fef08a" : "#f5d0fe"}
              />
              <Circle r={4} fill={e.elite ? "#fb7185" : "#7dd3fc"} />
            </G>
          ))}
          <G x={px} y={py}>
            <Polygon
              points={[
                [0, -ph],
                [pw / 2, 0],
                [pw / 2, ph / 2],
                [0, ph / 3],
                [-pw / 2, ph / 2],
                [-pw / 2, 0],
              ]
                .map((p) => p.join(","))
                .join(" ")}
              fill="#e9f2ff"
            />
            {[-1, 1].map((side) => (
              <G key={side}>
                <Polygon
                  points={[
                    [(side * pw) / 2, ph / 2],
                    [side * pw * 0.72, ph * 0.3],
                    [side * pw * 0.3, ph * 0.2],
                  ]
                    .map((p) => p.join(","))
                    .join(" ")}
                  fill="#0891b2"
                />
                <Ellipse
                  cx={side * pw * 0.28}
                  cy={ph / 2 + 4}
                  rx={3}
                  ry={9}
                  fill={gold}
                />
              </G>
            ))}
            <Ellipse cy={-4} rx={4} ry={8} fill={cyan} />
            {g.stun > 0 && (
              <Circle
                r={pw * 1.5}
                stroke="#a78bfa"
                opacity={0.5}
                fill="none"
                strokeWidth={3}
              />
            )}
          </G>
          {g.particles.map((p, i) => (
            <Circle
              key={i}
              cx={p.x * w}
              cy={p.y * h}
              r={1.8}
              fill={p.color}
              opacity={Math.min(1, p.life / 28)}
            />
          ))}
          {g.warning > 0 && (
            <SvgText
              x={cx}
              y={cy - 40}
              textAnchor="middle"
              fill={gold}
              fontSize={15}
              fontWeight="bold"
              opacity={0.4 + 0.5 * Math.abs(Math.sin(g.warning / 12))}
            >
              {"SEKTOR " +
                fmt(g.wave) +
                (g.boss ? " — BOSS IM ANFLUG" : " INCOMING")}
            </SvgText>
          )}
        </>
      )}
    </Svg>
  );
}
function Bar({ label, value, color, onPress, disabled }) {
  const content = (
    <>
      <View style={{ ...row, justifyContent: "space-between" }}>
        <Txt style={{ color: "#a7b6d5", fontSize: 11 }}>{label}</Txt>
        <Txt style={{ fontSize: 11, fontWeight: "700" }}>
          {Math.round(value)}%
        </Txt>
      </View>
      <View
        style={{
          backgroundColor: "#ffffff22",
          height: 5,
          borderRadius: 999,
          marginTop: 3,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: Math.max(0, Math.min(100, value)) + "%",
            height: 5,
            backgroundColor: color,
            borderRadius: 999,
          }}
        />
      </View>
    </>
  );
  return onPress ? (
    <Pressable
      accessibilityLabel="EMP entladen"
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        justifyContent: "center",
        opacity: disabled ? 0.72 : 1,
      }}
    >
      {content}
    </Pressable>
  ) : (
    <View>{content}</View>
  );
}
export function NeonStarfighter({ current = true }) {
  const session = useRef(createSession()),
    game = useRef(null),
    [, refresh] = useState(0),
    [tab, setTab] = useState("Status"),
    [status, setStatus] = useState(
      "Bereit im Hangar — Klasse wählen und Mission starten.",
    );
  const [size, setSize] = useState({ width: 0, height: 0 });
  const isCurrent = () =>
    typeof current === "function" ? current() : current !== false;
  const g = game.current,
    s = session.current;
  const rerender = () => refresh((n) => n + 1);
  function open() {
    if (isCurrent()) {
      game.current = createRun(s);
      rerender();
    }
  }
  function hangar() {
    game.current = null;
    setStatus("Zurück im Hangar — Upgrades prüfen und erneut starten.");
    rerender();
  }
  useEffect(() => {
    // Freeze on any background transition; no unattended simulation.
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active" && game.current) {
        pause(game.current, true);
        rerender();
      }
    });
    return () => listener.remove();
  }, []);
  useEffect(() => {
    if (!isCurrent() && game.current) {
      pause(game.current, true);
      rerender();
    }
  }, [current]);
  const active = g && g.mode !== "gameover";
  useEffect(() => {
    if (!active || !isCurrent()) return;
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const run = game.current;
      if (run && !isCurrent()) {
        pause(run, true);
        rerender();
      } else if (run && !run.paused) {
        step(run, session.current, (now - last) / 1000);
        rerender();
      }
      last = now;
    }, 32);
    return () => clearInterval(id);
  }, [active, current, g]);
  const move = (e, start) => {
    if (!isCurrent() || !g || g.paused || !size.width || !size.height) return;
    if (g.mode === "hacking") {
      if (start) {
        tryHack(g, s);
        rerender();
      }
      return;
    }
    const { locationX, locationY } = e.nativeEvent;
    aim(g, locationX / size.width, locationY / size.height);
    rerender();
  };
  if (!isCurrent()) return null;
  if (!g)
    return (
      <View
        style={{
          backgroundColor: "#000",
          paddingHorizontal: 12,
          paddingVertical: 20,
          gap: 12,
        }}
      >
        <Txt style={{ textAlign: "center", fontSize: 30, fontWeight: "700" }}>
          Neon Starfighter
        </Txt>
        <Txt style={{ textAlign: "center", fontSize: 15, color: muted }}>
          Wähle dein Schiff und rüste es auf.
        </Txt>
        <View style={{ ...row, justifyContent: "space-between" }}>
          <Txt style={{ color: muted }}>
            Credits{" "}
            <Txt style={{ color: gold, fontWeight: "700" }}>{s.credits}</Txt>
          </Txt>
          <Txt style={{ color: muted }}>
            Rang <Txt style={{ fontWeight: "700" }}>{rank(s.credits)}</Txt>
          </Txt>
        </View>
        <View style={row}>
          {Object.entries(CLASSES).map(([id, c]) => (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityState={{ selected: s.cls === id }}
              onPress={() => {
                s.cls = id;
                rerender();
              }}
              style={{
                flex: 1,
                minHeight: 68,
                padding: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: s.cls === id ? muted : panel,
                backgroundColor: s.cls === id ? control : panel,
              }}
            >
              <Txt style={{ fontSize: 15, fontWeight: "700" }}>{c.name}</Txt>
              <Txt style={{ fontSize: 13, color: muted }}>{c.desc}</Txt>
            </Pressable>
          ))}
        </View>
        <View style={{ ...row, gap: 3 }}>
          {labels.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              onPress={() => setTab(t)}
              style={{
                flex: 1,
                minHeight: 44,
                borderRadius: 8,
                backgroundColor: tab === t ? control : "#000",
                ...center,
              }}
            >
              <Txt
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: tab === t ? fg : muted,
                }}
              >
                {t}
              </Txt>
            </Pressable>
          ))}
        </View>
        <View style={{ gap: 8, minHeight: 120 }}>
          {tab === "Status" &&
            Object.entries(UPGRADES).map(([id, u]) => (
              <Card
                key={id}
                name={u.name}
                desc={u.desc + " (Stufe " + s.up[id] + "/5)"}
                price={s.up[id] >= 5 ? "MAX" : u.price * s.up[id] + " C"}
                done={s.up[id] >= 5}
                onPress={() => {
                  setStatus(purchase(s, "upgrade", id));
                  rerender();
                }}
              />
            ))}
          {tab === "Arsenal" &&
            Object.entries(WEAPONS).map(([id, u]) => (
              <Card
                key={id}
                name={u.name}
                desc={
                  u.desc +
                  (s.weapon === id
                    ? " · Ausgerüstet"
                    : s.owned[id]
                      ? " · Bereit"
                      : "")
                }
                price={
                  s.weapon === id
                    ? "Aktiv"
                    : s.owned[id]
                      ? "Ausrüsten"
                      : u.price + " C"
                }
                selected={s.weapon === id}
                onPress={() => {
                  setStatus(purchase(s, "weapon", id));
                  rerender();
                }}
              />
            ))}
          {tab === "Missionen" &&
            MISSIONS.map(([id, ic, name, desc, value]) => (
              <Card
                key={id}
                name={ic + " " + name}
                desc={desc}
                price={s.missions[id] ? "✓ Erledigt" : "+" + value + " C"}
                done={!!s.missions[id]}
              />
            ))}
          {tab === "Profil" && (
            <>
              <Txt style={{ color: muted, fontSize: 12 }}>Pilotenname</Txt>
              <TextInput
                accessibilityLabel="Pilotenname"
                value={s.pilot}
                placeholder="Pilot"
                placeholderTextColor={muted}
                maxLength={18}
                onChangeText={(text) => {
                  s.pilot = text;
                  rerender();
                }}
                style={{
                  backgroundColor: panel,
                  borderRadius: 999,
                  color: fg,
                  paddingHorizontal: 14,
                  minHeight: 44,
                  textAlign: "center",
                }}
              />
              <Txt style={{ color: muted, fontSize: 12 }}>Abzeichen</Txt>
              <View style={row}>
                {AVATARS.map((a) => (
                  <Pressable
                    key={a}
                    accessibilityLabel={"Abzeichen " + a}
                    accessibilityRole="button"
                    accessibilityState={{ selected: s.avatar === a }}
                    onPress={() => {
                      s.avatar = a;
                      rerender();
                    }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      backgroundColor: s.avatar === a ? control : panel,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: s.avatar === a ? muted : panel,
                      ...center,
                    }}
                  >
                    <Txt style={{ fontSize: 20 }}>{a}</Txt>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          {tab === "KI-Kern" && (
            <View
              style={{ backgroundColor: panel, padding: 12, borderRadius: 14 }}
            >
              <Txt>
                <Txt style={{ fontWeight: "700", color: cyan }}>KI-Kern: </Txt>
                {advice(null, s)}
              </Txt>
            </View>
          )}
        </View>
        <Btn primary onPress={open} style={{ minHeight: 50 }}>
          Mission starten
        </Btn>
        <Txt
          accessibilityLiveRegion="polite"
          style={{ textAlign: "center", color: muted, fontSize: 13 }}
        >
          {status}
        </Txt>
        <Txt style={{ textAlign: "center", color: muted, fontSize: 13 }}>
          Mit dem Finger in alle Richtungen ziehen, das Schiff feuert selbst.
        </Txt>
        <Txt style={{ textAlign: "center", color: muted, fontSize: 12 }}>
          Spielstand nur für diese Sitzung
        </Txt>
        {s.best > 0 && (
          <Btn
            onPress={() => {
              s.best = 0;
              setStatus("Sitzungsbest zurückgesetzt.");
              rerender();
            }}
          >
            Sitzungsbest zurücksetzen
          </Btn>
        )}
      </View>
    );
  return (
    <Modal
      visible={isCurrent()}
      animationType="none"
      onRequestClose={() => {
        pause(g, true);
        hangar();
      }}
    >
      <View style={{ flex: 1, backgroundColor: "#070b18", paddingTop: 20 }}>
        <View
          style={{
            ...row,
            justifyContent: "space-between",
            padding: 10,
            backgroundColor: "#000",
          }}
        >
          <View>
            <Txt style={{ fontSize: 11 }}>Alo Arcade</Txt>
            <Txt style={{ fontWeight: "700", fontSize: 16 }}>
              Neon Starfighter
            </Txt>
          </View>
          <Btn onPress={hangar} label="Zum Hangar">
            Hangar
          </Btn>
        </View>
        <View
          style={{
            ...row,
            justifyContent: "space-between",
            paddingHorizontal: 10,
            paddingBottom: 8,
            backgroundColor: "#000",
          }}
        >
          {[
            ["Punkte", g.score],
            ["Sektor", fmt(g.wave)],
            ["Credits", s.credits],
            ["Sitzungsbest", Math.max(s.best, g.score)],
          ].map(([label, value]) => (
            <Txt
              key={label}
              style={{
                fontSize: 11,
                color: label === "Credits" ? gold : muted,
              }}
            >
              {label}{" "}
              <Txt style={{ fontSize: 11, fontWeight: "700" }}>{value}</Txt>
            </Txt>
          ))}
        </View>
        <View
          style={{ flex: 1 }}
          onLayout={(e) => setSize(e.nativeEvent.layout)}
        >
          <View
            accessibilityLabel="Spielfeld, Schiff mit Finger bewegen"
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: 0,
              right: 0,
            }}
            onStartShouldSetResponder={() => active && !g.paused}
            onMoveShouldSetResponder={() => active && !g.paused}
            onResponderGrant={(e) => move(e, true)}
            onResponderMove={(e) => move(e, false)}
            onResponderTerminationRequest={() => false}
          >
            {size.width > 0 && size.height > 0 && (
              <Stage g={g} w={size.width} h={size.height} />
            )}
          </View>
          <View
            pointerEvents="box-none"
            style={{ position: "absolute", left: 10, right: 10, top: 8 }}
          >
            <Txt
              pointerEvents="none"
              style={{
                textAlign: "center",
                fontSize: 11,
                color: fg,
                marginBottom: 8,
              }}
            >
              {g.status}
            </Txt>
            <View
              pointerEvents="box-none"
              style={{
                ...row,
                alignItems: "flex-start",
                justifyContent: "space-between",
              }}
            >
              <View style={{ width: "46%" }}>
                <Bar
                  label="Schild"
                  value={(100 * g.shield) / g.maxShield}
                  color={cyan}
                />
                <Bar
                  label="EMP"
                  value={g.emp}
                  color="#a78bfa"
                  disabled={g.emp < 100 || g.paused || g.mode !== "playing"}
                  onPress={() => {
                    if (isCurrent()) {
                      discharge(g, s);
                      rerender();
                    }
                  }}
                />
                {g.combo > 1 && (
                  <Txt style={{ fontSize: 11, color: gold, fontWeight: "700" }}>
                    x{g.combo} Combo
                  </Txt>
                )}
              </View>
              <View
                style={{
                  backgroundColor: "#0b1228cc",
                  padding: 8,
                  borderRadius: 999,
                  borderColor: "#5ee7ff44",
                  borderWidth: 1,
                }}
              >
                <Txt style={{ fontSize: 12 }}>
                  Mission{" "}
                  <Txt style={{ color: cyan, fontSize: 12 }}>
                    {g.paused
                      ? "Pause"
                      : g.mode === "hacking"
                        ? "Hack läuft"
                        : g.mode === "gameover"
                          ? "Beendet"
                          : "Sektor " + fmt(g.wave)}
                  </Txt>
                </Txt>
              </View>
            </View>
          </View>
          {g.paused && active && (
            <View
              pointerEvents="none"
              style={{
                position: "absolute",
                top: "44%",
                alignSelf: "center",
                backgroundColor: "#000e",
                padding: 16,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: "#555",
                ...center,
              }}
            >
              <Txt style={{ fontSize: 18, fontWeight: "700" }}>Pause</Txt>
              <Txt style={{ fontSize: 12, color: muted }}>
                Weiter mit der Schaltfläche
              </Txt>
            </View>
          )}
          {g.mode === "gameover" && (
            <ScrollView
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                backgroundColor: "#000",
              }}
              contentContainerStyle={{
                flexGrow: 1,
                justifyContent: "center",
                padding: 16,
                gap: 14,
              }}
            >
              <Txt
                style={{ fontSize: 30, fontWeight: "700", textAlign: "center" }}
              >
                Mission beendet
              </Txt>
              {g.record && (
                <Txt
                  style={{
                    fontWeight: "700",
                    color: gold,
                    textAlign: "center",
                  }}
                >
                  ★ Neuer Sitzungsbest ★
                </Txt>
              )}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {[
                  ["Punkte", g.score],
                  ["Sektor", fmt(g.wave)],
                  ["Abschüsse", g.kills],
                  ["Credits verdient", g.earned],
                ].map(([label, value]) => (
                  <View
                    key={label}
                    style={{
                      width: "48%",
                      padding: 12,
                      borderRadius: 14,
                      backgroundColor: panel,
                    }}
                  >
                    <Txt style={{ color: muted, fontSize: 11 }}>{label}</Txt>
                    <Txt style={{ fontSize: 22, fontWeight: "700" }}>
                      {value}
                    </Txt>
                  </View>
                ))}
              </View>
              <Btn primary onPress={open}>
                Erneut starten
              </Btn>
              <Btn onPress={hangar}>Zum Hangar</Btn>
            </ScrollView>
          )}
        </View>
        {active && (
          <View
            style={{
              ...row,
              justifyContent: "center",
              paddingBottom: 20,
              paddingTop: 8,
              backgroundColor: "#070b18",
            }}
          >
            <Btn
              onPress={() => {
                if (isCurrent()) {
                  pause(g, !g.paused);
                  rerender();
                }
              }}
            >
              {g.paused ? "Weiter" : "Pause"}
            </Btn>
          </View>
        )}
      </View>
    </Modal>
  );
}
