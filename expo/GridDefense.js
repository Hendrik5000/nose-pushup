import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Svg, { Circle, G, Line, Polygon, Polyline, Rect, Text as SvgText } from "react-native-svg";
import {
  COLS,
  ROWS,
  TILE,
  WIDTH,
  HEIGHT,
  ROUTE,
  TOWERS,
  ENEMIES,
  isRoute,
  freshGrid,
  hasProgress,
  locked,
  chooseTower,
  pressCell,
  sellTower,
  startWave,
  resetGrid,
  status,
  stepGrid,
} from "./grid-defense-native";

const ink = "#f5f5f5",
  muted = "#b7b7b7",
  panel = "#181818",
  control = "#272727",
  cyan = "#58d8cb";
const title = { fontSize: 14, fontWeight: "600", color: ink };
const small = { fontSize: 12, color: muted };
const box = { backgroundColor: panel, borderRadius: 16, padding: 8, gap: 8 };
const row = { flexDirection: "row", alignItems: "center", gap: 5 };
const point = (n) => (n + 0.5) * TILE;
const path = ROUTE.map((p) => p.join(",")).join(" ");
function Button({ label, action, disabled = false, primary = false, style, selected }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={action}
      style={[
        {
          minHeight: 44,
          borderRadius: 999,
          backgroundColor: primary ? ink : control,
          alignItems: "center",
          justifyContent: "center",
          paddingHorizontal: 11,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <Text
        style={{
          color: primary ? "#000" : ink,
          fontSize: 14,
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
function Meter({ value, max, color = cyan, label }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max, now: Math.min(value, max) }}
      style={{ height: 4, backgroundColor: "#303030", borderRadius: 99, overflow: "hidden" }}
    >
      <View
        style={{
          width: Math.max(0, Math.min(100, (100 * value) / max)) + "%",
          height: 4,
          backgroundColor: color,
          borderRadius: 99,
        }}
      />
    </View>
  );
}
function Metric({ label, value, color = ink, meter }) {
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        gap: 3,
        backgroundColor: panel,
        borderRadius: 14,
        paddingVertical: 7,
        paddingHorizontal: 8,
      }}
    >
      <Text numberOfLines={1} style={{ color: muted, fontSize: 11, fontWeight: "600" }}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.55}
        style={{ color, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
      {meter}
    </View>
  );
}
const Backdrop = memo(function Backdrop() {
  return (
    <G>
      <Rect width={WIDTH} height={HEIGHT} fill="#0d1825" />
      {Array.from({ length: ROWS * COLS }, (_, i) => (
        <Rect
          key={i}
          x={(i % COLS) * TILE}
          y={Math.floor(i / COLS) * TILE}
          width={TILE}
          height={TILE}
          fill={((i % COLS) + Math.floor(i / COLS)) % 2 ? "#0f1b29" : "#101e2d"}
        />
      ))}
      {Array.from({ length: COLS + 1 }, (_, i) => (
        <Line
          key={"x" + i}
          x1={i * TILE}
          x2={i * TILE}
          y1={0}
          y2={HEIGHT}
          stroke="#203246"
          strokeWidth={1}
        />
      ))}
      {Array.from({ length: ROWS + 1 }, (_, i) => (
        <Line
          key={"y" + i}
          y1={i * TILE}
          y2={i * TILE}
          x1={0}
          x2={WIDTH}
          stroke="#203246"
          strokeWidth={1}
        />
      ))}
      <Polyline
        points={path}
        fill="none"
        stroke="#20394d"
        strokeWidth={43}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline points={path} fill="none" stroke="#2d5c70" strokeWidth={2} strokeDasharray="8 13" />
      <SvgText x={5} y={point(4) - 29} fill="#8bc5d0" fontSize={9} fontWeight="700">
        IN
      </SvgText>
      <SvgText x={WIDTH - 34} y={point(2) - 29} fill="#8bc5d0" fontSize={9} fontWeight="700">
        OUT
      </SvgText>
    </G>
  );
});
function TowerGlyph({ tower, selected }) {
  const t = TOWERS[tower.type],
    x = point(tower.x),
    y = point(tower.y);
  return (
    <G x={x} y={y}>
      {selected && (
        <Circle
          r={t.radius}
          fill={t.color}
          fillOpacity={0.05}
          stroke={t.color}
          strokeOpacity={0.6}
          strokeWidth={1.5}
          strokeDasharray="5 6"
        />
      )}
      <Circle r={18} fill="#0a1420" stroke={t.color} strokeWidth={2} />
      <G rotation={(tower.angle * 180) / Math.PI}>
        <Rect x={-1} y={-4} width={23} height={8} fill={t.color} />
        <Circle r={8} fill="#dceaf4" />
      </G>
      <Circle cx={14} cy={14} r={3} fill={t.color} />
    </G>
  );
}
function EnemyGlyph({ enemy }) {
  const color = enemy.flash > 0 ? "#fff" : ENEMIES[enemy.type].color;
  const hp = Math.max(0, Math.min(1, enemy.hp / enemy.max));
  return (
    <G x={enemy.x} y={enemy.y}>
      {enemy.type === "armor" ? (
        <Polygon points="12,0 6,10.4 -6,10.4 -12,0 -6,-10.4 6,-10.4" fill={color} />
      ) : (
        <G rotation={enemy.type === "runner" ? 45 : 0}>
          <Rect x={-9.5} y={-9.5} width={19} height={19} fill={color} />
        </G>
      )}
      <Rect x={-12.5} y={-21} width={25} height={4} fill="#07101b" />
      <Rect x={-12.5} y={-21} width={25 * hp} height={4} fill={hp < 0.35 ? "#ff7c87" : "#7ee0c6"} />
    </G>
  );
}
const TouchGrid = memo(function TouchGrid({ onCell, disabled, towerCells }) {
  return (
    <View
      pointerEvents={disabled ? "none" : "auto"}
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
    >
      {Array.from({ length: ROWS }, (_, y) => (
        <View key={y} style={{ flex: 1, flexDirection: "row" }}>
          {Array.from({ length: COLS }, (_, x) => {
            const tower = towerCells[x + "," + y],
              blocked = isRoute(x, y);
            return (
              <Pressable
                key={x}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel={
                  "Reihe " +
                  (y + 1) +
                  ", Feld " +
                  (x + 1) +
                  ": " +
                  (tower ? TOWERS[tower].label : blocked ? "Gegnerpfad" : "frei")
                }
                onPress={() => onCell(x, y)}
                style={({ pressed }) => ({
                  flex: 1,
                  backgroundColor: pressed ? (blocked ? "#ff7c8744" : "#58d8cb44") : "transparent",
                })}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
});
function Field({ g, onCell, wide }) {
  const towerKey = g.towers.map((t) => [t.x, t.y, t.type].join(":")).join("|");
  const cached = React.useMemo(
    () => Object.fromEntries(g.towers.map((t) => [t.x + "," + t.y, t.type])),
    [towerKey],
  );
  const s = status(g);
  return (
    <View
      style={{
        flex: wide ? 1 : undefined,
        backgroundColor: panel,
        borderRadius: 12,
        overflow: "hidden",
      }}
    >
      <View style={{ ...row, justifyContent: "space-between", padding: 8 }}>
        <View>
          <Text style={title}>Sektor 01</Text>
          <Text style={small}>
            {g.phase === "lost"
              ? "Kern ausgefallen"
              : g.paused
                ? "Pausiert"
                : g.phase === "wave"
                  ? "Welle läuft"
                  : "Bauphase"}
          </Text>
        </View>
        <Button label="Pause" disabled={locked(g)} action={onCell.pause} />
      </View>
      <View style={{ gap: 5, paddingHorizontal: 10, paddingBottom: 9 }}>
        <View style={{ ...row, justifyContent: "space-between" }}>
          <Text style={small}>
            {g.phase === "lost"
              ? "Welle beendet"
              : g.phase === "wave"
                ? "Wellenfortschritt"
                : "Nächste Welle " + (g.wave + 1)}
          </Text>
          <Text style={{ ...small, color: ink, fontWeight: "700" }}>
            {s.resolved} / {s.total}
          </Text>
        </View>
        <Meter value={s.resolved} max={s.total} label="Wellenfortschritt" />
      </View>
      <View
        style={{
          width: "100%",
          aspectRatio: WIDTH / HEIGHT,
          backgroundColor: "#0d1825",
          overflow: "hidden",
          borderRadius: 8,
        }}
      >
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <Svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" height="100%">
            <Backdrop />
            {g.towers.map((t) => (
              <TowerGlyph key={t.id} tower={t} selected={t.id === g.selectedId} />
            ))}
            {g.pulses.map((p) => (
              <Circle key={p.id} cx={p.x} cy={p.y} r={3.5} fill={TOWERS[p.type].color} />
            ))}
            {g.enemies.map((enemy) => (
              <EnemyGlyph key={enemy.id} enemy={enemy} />
            ))}
          </Svg>
        </View>
        <TouchGrid onCell={onCell.tap} disabled={locked(g)} towerCells={cached} />
      </View>
      {wide && (
        <Text style={{ ...small, padding: 9 }}>
          Gegnerpfad · Impuls · Schnellfeuer · Mörser · Kälte
        </Text>
      )}
    </View>
  );
}
const rules = [
  "Gegner folgen dem markierten Pfad zum Netzwerkkern.",
  "Setze Türme neben den Pfad; jedes Modell hat andere Stärken.",
  "Besiegte Gegner bringen Credits. Überstandene Wellen geben einen Bonus.",
  "Der Kern verliert Energie, wenn Gegner das Ziel erreichen.",
];
function GridSession({ current, options }) {
  const ref = useRef(null),
    live = useRef(current),
    mounted = useRef(true);
  if (!ref.current) ref.current = freshGrid();
  live.current = current;
  const [, refresh] = useState(0),
    [plan, setPlan] = useState(false),
    [help, setHelp] = useState(false);
  const draw = useCallback(() => {
    if (mounted.current) refresh((v) => v + 1);
  }, []);
  const mutate = useCallback(
    (fn) => {
      if (typeof live.current !== "function" || !live.current()) return;
      fn(ref.current);
      draw();
    },
    [draw],
  );
  const touch = useCallback((x, y) => mutate((g) => pressCell(g, x, y)), [mutate]);
  const pause = useCallback(
    () =>
      mutate((g) => {
        if (!locked(g)) {
          g.paused = true;
          g.message = "Spiel pausiert.";
        }
      }),
    [mutate],
  );
  const fieldActions = React.useMemo(() => ({ tap: touch, pause }), [touch, pause]);
  useEffect(() => {
    mounted.current = true;
    let last = Date.now(),
      revoked = false;
    const timer = setInterval(() => {
      const now = Date.now(),
        dt = (now - last) / 1000;
      last = now;
      if (typeof live.current !== "function" || !live.current()) {
        if (!revoked) {
          ref.current = freshGrid();
          ref.current.paused = true;
          revoked = true;
          draw();
        }
        return;
      }
      revoked = false;
      if (stepGrid(ref.current, dt)) draw();
    }, 40);
    const bg = AppState.addEventListener("change", (s) => {
      if (s !== "active" && ref.current.phase !== "lost") {
        ref.current.paused = true;
        draw();
      }
    });
    return () => {
      mounted.current = false;
      clearInterval(timer);
      bg.remove();
    };
  }, [draw]);
  const g = ref.current,
    { width } = useWindowDimensions(),
    wide = width >= 1000,
    summary = status(g);
  const selected = g.towers.find((t) => t.id === g.selectedId),
    spec = TOWERS[selected?.type ?? g.selectedType];
  const canPlay = typeof current === "function" && current();
  if (!canPlay) return null;
  const restart = () =>
    mutate((state) => {
      if (state.phase === "lost" || !hasProgress(state)) {
        ref.current = resetGrid(state);
        return;
      }
      state.confirming = true;
    });
  const resume = () =>
    mutate((state) => {
      if (!state.confirming) {
        state.paused = false;
        state.message = state.phase === "wave" ? "Welle fortgesetzt." : "Bauphase fortgesetzt.";
      }
    });
  const reset = () =>
    mutate((state) => {
      ref.current = resetGrid(state);
    });
  const hints = options?.ready ? options.value.showHints : true;
  return (
    <View style={{ backgroundColor: "#000", gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: ink, fontWeight: "800", fontSize: 20 }}>
        Grid Defense
      </Text>
      <View style={row}>
        <Metric label="Welle" value={g.wave} />
        <Metric
          label="Kern"
          color={g.core <= 25 ? "#ff7c87" : cyan}
          value={g.core + "%"}
          meter={
            <Meter
              value={g.core}
              max={100}
              color={g.core <= 25 ? "#ff7c87" : cyan}
              label="Kernenergie"
            />
          }
        />
        <Metric label="Credits" color="#f3cf85" value={g.credits} />
        <Metric label="Gegner" value={summary.remaining} />
      </View>
      <View style={{ gap: 8, ...(wide ? { flexDirection: "row", alignItems: "flex-start" } : {}) }}>
        <Field g={g} onCell={fieldActions} wide={wide} />
        <View style={{ gap: 7, ...(wide ? { width: 340 } : {}) }}>
          <View style={box}>
            {wide && (
              <Text style={title}>
                Verteidigung bauen ·{" "}
                {g.phase === "lost" ? "Ende" : g.phase === "wave" ? "Kampf" : "Bauphase"}
              </Text>
            )}
            <View style={{ ...row, alignItems: "stretch" }}>
              {Object.entries(TOWERS).map(([id, t]) => {
                const active = id === g.selectedType,
                  disabled = locked(g);
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active, disabled }}
                    accessibilityLabel={t.label + ", kostet " + t.cost + " Credits"}
                    disabled={disabled}
                    onPress={() => mutate((state) => chooseTower(state, id))}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      paddingVertical: 8,
                      paddingHorizontal: 2,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: active ? cyan : "transparent",
                      backgroundColor: control,
                      alignItems: "center",
                      gap: 4,
                      opacity: disabled ? 0.55 : 1,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderWidth: 1,
                        borderColor: t.color,
                        borderRadius: 9,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text style={{ color: t.color, fontWeight: "800", fontSize: 10 }}>
                        {t.short}
                      </Text>
                    </View>
                    <Text
                      style={{ color: ink, fontSize: 11, fontWeight: "700", textAlign: "center" }}
                    >
                      {t.label}
                    </Text>
                    <Text style={{ color: muted, fontSize: 11 }}>{t.cost} Credits</Text>
                  </Pressable>
                );
              })}
            </View>
            {wide && hints && (
              <Text style={small}>
                Turm wählen, dann ein freies Feld antippen. Türme feuern automatisch.
              </Text>
            )}
          </View>
          <View style={box}>
            {wide && <Text style={title}>Auswahl</Text>}
            <View style={{ backgroundColor: control, borderRadius: 9, padding: 9, gap: 3 }}>
              <Text style={title}>
                {spec ? spec.label + (selected ? "" : " ausgewählt") : "Keine Auswahl"}
              </Text>
              <Text style={{ ...small, fontSize: 13 }}>
                {selected
                  ? `Reichweite ${Math.round(spec.radius / TILE)} Felder · ${spec.power} Schaden je Treffer`
                  : spec
                    ? spec.cost + " Credits · tippe ein freies Feld an."
                    : hints
                      ? "Wähle einen Turm oder tippe einen gebauten Turm an."
                      : ""}
              </Text>
            </View>
            {selected && (
              <Button
                label="Turm verkaufen · 50 % zurück"
                disabled={locked(g)}
                action={() => mutate(sellTower)}
              />
            )}
            <View style={{ ...row, marginTop: 1 }}>
              <Button
                style={{ flex: 1 }}
                label={
                  g.phase === "lost"
                    ? "Spiel beendet"
                    : g.phase === "wave"
                      ? "Welle läuft"
                      : "Welle starten"
                }
                primary
                disabled={locked(g) || g.phase !== "build"}
                action={() => mutate(startWave)}
              />
              <Button
                style={{ flex: 1 }}
                label="Neu starten"
                disabled={g.paused || g.confirming}
                action={restart}
              />
            </View>
            <Text accessibilityLiveRegion="polite" style={{ ...small, fontSize: 13 }}>
              {g.message}
            </Text>
          </View>
          <View style={box}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: plan }}
              onPress={() => setPlan((v) => !v)}
              style={{
                ...row,
                minHeight: 44,
                justifyContent: "space-between",
                paddingHorizontal: 6,
              }}
            >
              <Text style={title}>
                {g.phase === "lost"
                  ? "Runde beendet"
                  : g.phase === "wave"
                    ? "Welle " + g.wave
                    : "Nächste Welle " + (g.wave + 1)}
              </Text>
              <Text style={small}>
                {g.phase === "lost"
                  ? "Keine weiteren Gegner"
                  : summary.planSize + (g.phase === "wave" ? " verbleibend" : " Gegner")}{" "}
                {plan ? "▴" : "▾"}
              </Text>
            </Pressable>
            {plan && (
              <>
                {Object.entries(ENEMIES).map(([key, e]) => (
                  <View
                    key={key}
                    style={{ ...row, paddingHorizontal: 6, justifyContent: "space-between" }}
                  >
                    <Text style={small}>{e.label}</Text>
                    <Text style={title}>{summary.counts[key]}</Text>
                  </View>
                ))}
                <Text style={{ ...small, padding: 6 }}>
                  Geschaffte Wellen: {g.completed} · Sitzungsbestwert: {g.best} · Beendet:{" "}
                  {g.finished} · Abgebrochen: {g.aborted}
                </Text>
              </>
            )}
          </View>
          <View style={box}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: help }}
              onPress={() => setHelp((v) => !v)}
              style={{
                ...row,
                minHeight: 44,
                paddingHorizontal: 6,
                justifyContent: "space-between",
              }}
            >
              <Text style={title}>Spielregeln</Text>
              <Text style={small}>{help ? "▴" : "▾"}</Text>
            </Pressable>
            {help &&
              rules.map((r, i) => (
                <Text key={r} style={{ ...small, paddingHorizontal: 6 }}>
                  {i + 1}. {r}
                </Text>
              ))}
          </View>
        </View>
      </View>
      <Text style={{ ...small, textAlign: "center", paddingBottom: 8 }}>
        Spielstand nur für diese Sitzung
      </Text>
      <Modal
        transparent
        animationType="none"
        visible={g.paused || g.confirming}
        onRequestClose={
          g.confirming
            ? () =>
                mutate((s) => {
                  s.confirming = false;
                })
            : resume
        }
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#000c",
            alignItems: "center",
            justifyContent: "center",
            padding: 12,
          }}
        >
          <ScrollView
            style={{ flexGrow: 0, width: "100%", maxWidth: 440 }}
            contentContainerStyle={{
              backgroundColor: "#111",
              borderWidth: 1,
              borderColor: "#303030",
              borderRadius: 22,
              padding: 17,
              gap: 12,
            }}
          >
            {g.confirming ? (
              <>
                <Text accessibilityRole="header" style={{ ...title, fontSize: 18 }}>
                  Laufende Runde beenden?
                </Text>
                <Text style={small}>
                  Welle {g.wave} · {g.towers.length} Türme · {g.core}% Kernenergie. Ein Neustart
                  verwirft diese Runde.
                </Text>
                <Button
                  label="Weiterspielen"
                  action={() =>
                    mutate((s) => {
                      s.confirming = false;
                    })
                  }
                />
                <Button label="Neu starten" primary action={reset} />
              </>
            ) : (
              <>
                <Text style={{ ...small, color: cyan }}>Grid Defense · Einsatz</Text>
                <Text
                  accessibilityRole="header"
                  style={{ ...title, fontSize: 26, fontWeight: "800" }}
                >
                  Spiel pausiert
                </Text>
                <Text style={{ ...small, fontSize: 13 }}>
                  Dein Einsatz ist eingefroren. Setze ihn fort, wann du bereit bist.
                </Text>
                <View style={row}>
                  <Metric label="Welle" value={g.wave} />
                  <Metric label="Kernenergie" value={g.core + "%"} />
                </View>
                <View style={row}>
                  <Metric label="Credits" value={g.credits} />
                  <Metric label="Verbleibend" value={summary.remaining} />
                </View>
                <Button label="Fortsetzen" primary action={resume} />
                <Button label="Neu starten …" action={restart} />
              </>
            )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}
// The navigational owner is explicit. No persistence or data crosses session identity.
export function GridDefense({ uid, current, options }) {
  if (typeof uid !== "string" || !uid || typeof current !== "function" || !current()) return null;
  return <GridSession key={uid} current={current} options={options} />;
}
