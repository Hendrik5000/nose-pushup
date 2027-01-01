import type { AnyRouter } from "@tanstack/react-router";
import { getAloStartRedirect } from "@/lib/alo-start-page";
import { SLOW_SCROLL_KEY, WEAK_DEVICE_LIMIT } from "@/lib/alo-effects";
import { DEFAULT_DESIGN_STYLE, DESIGN_STYLES } from "@/lib/design-style";
import { CANVAS, DEFAULT_THEME, themeStartValues } from "@/lib/theme";

/** Script and stylesheet addresses of one page, on top of what every page loads. */
export type PageFiles = { scripts: string[]; styles: string[] };

const addressOf = (link: string | { href: string }) =>
  typeof link === "string" ? link : link.href;

/** Which files every browser file imports; from scripts/vite-client-chunks.ts. */
export type ClientChunks = Record<string, readonly string[]>;

/**
 * Files of the page behind an address. The signed-in area is rendered in the browser, so the
 * server's own page head stops at its frame, and it names only direct imports. Without this
 * list the browser finds the rest step by step, waiting for the network each time.
 */
export function pageFiles(router: AnyRouter, pathname: string, chunks: ClientChunks): PageFiles {
  const routes = router.ssr?.manifest?.routes ?? {};
  const linked = new Set<string>();
  const wanted: string[] = [];
  const styles = new Set<string>();
  const target = getAloStartRedirect(pathname) ?? pathname;
  // The page head names files up to the first part that only the browser renders.
  const { matches } = router.state;
  const frame = matches.findIndex((match) => match.ssr === false);
  const known = new Set<string>(
    matches.slice(0, frame < 0 ? undefined : frame + 1).map((match) => match.routeId),
  );
  for (const id of known)
    for (const link of routes[id]?.preloads ?? []) linked.add(addressOf(link));
  for (const { id } of router.getMatchedRoutes(target)[0]) {
    if (known.has(id)) continue;
    for (const link of routes[id]?.preloads ?? []) wanted.push(addressOf(link));
    for (const link of routes[id]?.css ?? []) styles.add(addressOf(link));
  }
  const seen = new Set<string>();
  const queue = [...wanted, ...linked];
  for (const file of queue) {
    if (seen.has(file)) continue;
    seen.add(file);
    queue.push(...(chunks[file] ?? []));
  }
  return { scripts: [...seen].filter((file) => !linked.has(file)), styles: [...styles] };
}

/** JSON that cannot end the surrounding script element. */
const literal = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

/**
 * Runs in the page head before anything is drawn:
 * - the saved colours, so a light Alo does not start black and then switch;
 * - the saved text size, contrast, motion and effects, so the waiting sign already keeps to them;
 * - the files of the page itself. Without a session every page leads to the login, so then
 *   the login is fetched instead. Whether someone may see a page is decided elsewhere.
 */
export function startScript(page: PageFiles, login: PageFiles, dock?: boolean): string {
  const styles = DESIGN_STYLES.map((style) => style.id);
  return `(function(themes,styles,page,login,dock){var d=document,root=d.documentElement,read=function(k){try{return localStorage.getItem(k)}catch(e){return null}};
var id=read("np-theme"),mode=read("alo-theme-mode"),own=read("alo-custom-accent"),style=read("np-design-style");
if(!Object.prototype.hasOwnProperty.call(themes,id))id=${literal(DEFAULT_THEME)};
if(mode!=="light"&&mode!=="dark")mode="system";
var bar=d.querySelector('meta[name="theme-color"]');if(bar&&(mode==="light"||mode==="system"&&matchMedia("(prefers-color-scheme: light)").matches))bar.content=${literal(CANVAS.light)};
root.dataset.theme=id;root.dataset.themeMode=mode;root.dataset.designStyle=styles.indexOf(style)<0?${literal(DEFAULT_DESIGN_STYLE)}:style;
var accent=themes[id];if(/^#[0-9a-f]{6}$/i.test(own||"")){var n=parseInt(own.slice(1),16);
var l=[n>>16,n>>8&255,n&255].map(function(v){v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)});l=.2126*l[0]+.7152*l[1]+.0722*l[2];
accent={"--primary":own,"--ring":own,"--glow-1":"color-mix(in srgb, "+own+" 24%, transparent)","--primary-foreground":1.05/(l+.05)>=4.5?"#ffffff":(l+.05)/.0643>=4.5?"#102033":"#000000"}}
for(var k in accent)root.style.setProperty(k,accent[k]);
var wish={};try{wish=JSON.parse(read("alo-local:a11y-prefs"))||{}}catch(e){}
if(wish.textScale==="gross"||wish.textScale==="xxl")root.dataset.aloTextScale=wish.textScale;
if(wish.motion==="reduced")root.dataset.aloMotion="reduced";if(wish.contrast==="hoch")root.dataset.aloContrast="hoch";
var few=function(n){return n>0&&n<=${WEAK_DEVICE_LIMIT}},slow=false;try{slow=sessionStorage.getItem(${literal(SLOW_SCROLL_KEY)})==="1"}catch(e){}
if(wish.effects==="reduced"||wish.effects!=="full"&&(slow||few(navigator.deviceMemory)||few(navigator.hardwareConcurrency)))root.dataset.aloEffects="reduced";
var session=false;try{for(var i=0;i<localStorage.length;i++)if(/^sb-.+-auth-token(\\.0)?$/.test(localStorage.key(i)))session=true}catch(e){}
root.dataset.aloStart=session?"app":"login";if(dock!==null)root.dataset.aloStartDock=dock?"visible":"hidden";var files=session?page:login,add=function(rel,as,href){var l=d.createElement("link");l.rel=rel;if(as){l.as=as;l.crossOrigin=""}l.href=href;d.head.appendChild(l)};
files.scripts.forEach(function(f){add("modulepreload","",f)});files.styles.forEach(function(f){add("preload","style",f)});
})(${literal(themeStartValues())},${literal(styles)},${literal(page)},${literal(login)},${literal(dock ?? null)})`;
}
