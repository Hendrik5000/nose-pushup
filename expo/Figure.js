import { exerciseFamily } from "./exercise-tone";
import React, { useEffect, useState } from "react";
import { AccessibilityInfo, Easing } from "react-native";
import Svg, { Circle, Path, Polyline, G } from "react-native-svg";
import { FIGURES } from "./poses";
const ease = Easing.bezier(0.45, 0, 0.3, 1);
export function Figure({
  id: exerciseId,
  previewVisible = true,
  moving = false,
  width = 150,
  height,
  color = "#c0dfff",
}) {
  const id = exerciseFamily(exerciseId);
  const drawing = Object.hasOwn(FIGURES, id) ? FIGURES[id] : null;
  const [frame, tick] = useState(0);
  useEffect(() => {
    let alive = true,
      token;
    tick(0);
    if (!drawing || !previewVisible) return;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!alive || reduced) return;
      const start = Date.now();
      const play = () => {
        if (!alive) return;
        const cycle = (Date.now() - start) / (1000 * drawing.seconds);
        if (!moving && cycle >= (id === "run" ? 4 : 2)) {
          tick(0);
          return;
        }
        tick(cycle % 1);
        token = requestAnimationFrame(play);
      };
      play();
    });
    return () => {
      alive = false;
      if (token) cancelAnimationFrame(token);
    };
  }, [id, moving, drawing, previewVisible]);
  if (!drawing) return null;
  const { poses } = drawing;
  const phase = frame * poses.length,
    i = Math.floor(phase),
    amount = ease(phase - i);
  const [head, body, arm, leg] = poses[i].map((part, k) => {
    const next = poses[(i + 1) % poses.length][k].split(/[ ,]/).map(Number);
    return part.split(/[ ,]/).map((x, j) => Number(x) + (next[j] - Number(x)) * amount);
  });
  return (
    <Svg width={width} height={height ?? (width * 80) / 124} viewBox="0 0 124 80">
      <G stroke={color} fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={7}>
        {drawing.bar ? (
          <Circle cx={59} cy={12} r={3.5} stroke="none" fill={color} opacity={0.35} />
        ) : (
          <Path d="M6 76.5H118" strokeWidth={2} opacity={0.35} />
        )}
        {leg && <Polyline points={leg.join(" ")} opacity={0.6} />}
        <Polyline points={body.join(" ")} />
        <Polyline points={arm.join(" ")} strokeWidth={5.5} />
      </G>
      <Circle cx={head[0]} cy={head[1]} r={6.5} fill={color} />
    </Svg>
  );
}
