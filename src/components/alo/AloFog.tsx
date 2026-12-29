import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/alo-motion";

const VERTEX = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

// Domain-warped value noise. T: seconds, S: surge (0–1), K: night (0–1).
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 R;uniform float T,S,K;out vec4 O;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);p=mat2(.8,.6,-.6,.8)*p+5.3;
  for(int i=0;i<4;i++){s+=a*n(p);p=m*p;a*=.5;}return s;}
void main(){
  vec2 uv=gl_FragCoord.xy/R;uv.y=1.-uv.y;
  vec2 p=vec2(uv.x*R.x/R.y,uv.y)*1.5;
  float t=T*.05;
  vec2 w=vec2(fbm(p*1.3+vec2(t,-t*.6)),fbm(p*1.3+vec2(-t*.8,t)+7.));
  float d=fbm(p*1.9+w*1.7+vec2(t*1.6,-t*1.1+S*.5));
  float low=smoothstep(.62,1.04,uv.y+(d-.5)*.4)*.65;
  float wisps=smoothstep(.42,.72,d)*smoothstep(.42,.64,uv.y)*smoothstep(.98,.72,uv.y)*.5;
  float front=1.02-S*.62;
  float rise=smoothstep(front-.02,front+.26,uv.y+(d-.5)*.5);
  float a=clamp(max(low+wisps,rise*.95),0.,1.);
  vec3 day=mix(vec3(.80,.88,.96),vec3(1.),d*1.2);
  vec3 night=mix(vec3(.05,.09,.17),vec3(.34,.45,.60),d*1.1);
  O=vec4(mix(day,night,K)*a,a);
}`;

const RISE_MS = 1500;
// Every new picture makes the whole page wait for the canvas. The fog drifts about one pixel per
// step at this pace, and it is so soft that a small canvas, enlarged by the browser, looks the same.
const LIFT_FRAME_MS = 1000 / 30;
const DRIFT_FRAME_MS = 1000 / 15;
const MAX_WIDTH = 210;

function prefersStillness() {
  const { aloEffects, aloMotion } = document.documentElement.dataset;
  return prefersReducedMotion() || aloEffects === "reduced" || aloMotion === "subtle";
}

/** Alo's themes express light and dark through `color-scheme`, not a class. */
function isDarkSurface(element: Element) {
  const scheme = getComputedStyle(element).colorScheme;
  if (scheme.includes("dark") !== scheme.includes("light")) return scheme.includes("dark");
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/**
 * Decorative live fog. It lifts once on arrival and again when the colour mode
 * changes. Without WebGL2 the canvas stays transparent; reduced motion draws a
 * single still frame. Rendering pauses while the page is hidden
 * or the canvas is scrolled out of view.
 */
export function AloFog({ tone }: { tone?: "night" }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
    if (!canvas || !gl) return;
    const program = createProgram(gl);
    if (!program) return;
    gl.useProgram(program);
    const [size, time, surge, night] = ["R", "T", "S", "K"].map((name) =>
      gl.getUniformLocation(program, name),
    );

    const root = document.documentElement;
    const isNight = () => tone === "night" || isDarkSurface(canvas);
    let target = isNight() ? 1 : 0;
    let mix = target;
    let liftStart = performance.now();
    let frame = 0;
    let timer = 0;
    let onScreen = true;
    let stopped = false;

    const draw = (now: number) => {
      const still = prefersStillness();
      const progress = still ? 1 : Math.min(1, (now - liftStart) / RISE_MS);
      mix = still ? target : mix + (target - mix) * 0.14;
      gl.uniform2f(size, canvas.width, canvas.height);
      gl.uniform1f(time, still ? 12 : now / 1000);
      gl.uniform1f(surge, Math.pow(1 - progress, 2.4));
      gl.uniform1f(night, mix);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      frame = timer = 0;
    };
    const loop = (now: number) => {
      frame = 0;
      draw(now);
      schedule();
    };
    // Waits with a timer, not with empty animation frames: those alone keep a page busy.
    const schedule = () => {
      if (frame || !onScreen || document.hidden || prefersStillness()) return;
      window.clearTimeout(timer);
      const moving = performance.now() - liftStart < RISE_MS || Math.abs(target - mix) > 0.01;
      timer = window.setTimeout(
        () => {
          timer = 0;
          frame = requestAnimationFrame(loop);
        },
        (moving ? LIFT_FRAME_MS : DRIFT_FRAME_MS) - 8,
      );
    };
    const refresh = () => {
      if (stopped) return;
      pause();
      draw(performance.now());
      schedule();
    };
    const resize = () => {
      const { clientWidth, clientHeight } = canvas;
      if (!clientWidth || !clientHeight) return;
      canvas.width = Math.min(clientWidth, MAX_WIDTH);
      canvas.height = Math.round((canvas.width * clientHeight) / clientWidth);
      gl.viewport(0, 0, canvas.width, canvas.height);
      refresh();
    };
    const syncMode = () => {
      const next = isNight() ? 1 : 0;
      if (next !== target) {
        target = next;
        liftStart = performance.now();
      }
      refresh();
    };
    const stop = () => {
      pause();
      stopped = true; // nothing restarts on a lost context
    };

    const sizes = new ResizeObserver(resize);
    sizes.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) return refresh();
      pause();
    });
    visibility.observe(canvas);
    const modes = new MutationObserver(syncMode);
    modes.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme", "data-theme-mode", "data-alo-motion", "data-alo-effects"],
    });
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scheme = window.matchMedia("(prefers-color-scheme: dark)");
    scheme.addEventListener("change", syncMode);
    motion.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    canvas.addEventListener("webglcontextlost", stop);

    return () => {
      stop();
      sizes.disconnect();
      visibility.disconnect();
      modes.disconnect();
      scheme.removeEventListener("change", syncMode);
      motion.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
      canvas.removeEventListener("webglcontextlost", stop);
      gl.deleteProgram(program);
    };
  }, [tone]);

  return <canvas ref={ref} className="alo-fog" aria-hidden="true" />;
}
