import React, { useId } from "react";
import Svg, {
  G,
  Path,
  LinearGradient,
  RadialGradient,
  Stop,
  Ellipse,
  Circle,
  Defs,
} from "react-native-svg";
export function Dawn() {
  const id = "u" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <Svg width="100%" height="100%" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice">
      <Defs>
        <LinearGradient id={id + "sky"} x2="0" y2="1">
          <Stop stopColor="#0c1746" />
          <Stop offset=".37" stopColor="#926b98" />
          <Stop offset=".56" stopColor="#ffba76" />
        </LinearGradient>
        <RadialGradient id={id + "glow"}>
          <Stop stopColor="#fff8b7" />
          <Stop offset="1" stopColor="#ffbd87" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={id + "sun"} x2="0" y2="1">
          <Stop stopColor="#fffde1" />
          <Stop offset="1" stopColor="#ffda88" />
        </LinearGradient>
        <LinearGradient id={id + "ridge"} x2=".8" y2=".6">
          <Stop stopColor="#6478eb" />
          <Stop offset="1" stopColor="#193aaf" />
        </LinearGradient>
        <LinearGradient id={id + "valley"} x2="0" y2="1">
          <Stop stopColor="#183a94" />
          <Stop offset="1" stopColor="#081739" />
        </LinearGradient>
      </Defs>
      <Path fill={`url(#${id}sky)`} d="M0 0H800V800H0Z" />
      <G>
        <Circle cx="505" cy="345" r="330" fill={`url(#${id}glow)`} />
        <Circle cx="505" cy="345" r="135" fill={`url(#${id}sun)`} />
      </G>
      <G fill="#fff9ee" opacity=".48">
        <Path d="M60 271q96-12 139-9t162 10Q203 277 60 271M489 329q167-18 280-2zM234 302q66-8 165 0z" />
      </G>
      <Path
        fill="#cb92a3"
        d="M0 364Q61 339 122 382T255 408L372 374Q406 361 476 404T654 377L800 316V800H0Z"
      />
      <Path fill="#927fbb" d="M0 428Q128 352 199 383T392 438C589 463 618 332 800 352V800H0Z" />
      <Path fill="#606dc5" d="M0 438C178 433 225 529 455 459S653 419 800 380V800H0Z" />
      <Path
        fill={`url(#${id}ridge)`}
        d="M0 354C127 366 169 433 282 452S428 526 601 496L800 551V800H0Z"
      />
      <Path fill="#284cc8" d="M800 417C645 418 629 474 518 499S307 592 0 514V800H800Z" />
      <Path fill={`url(#${id}valley)`} d="M0 449C183 458 259 615 485 559S700 474 800 471V800H0Z" />
      <Path fill="#091e52" d="M800 517C729 513 658 583 518 602S327 736 0 624V800H800Z" />
      <Path fill="#061431" d="M0 568Q109 554 272 665T800 619V800H0Z" />
      <G fill="none" stroke="#262e65" strokeLinecap="round" strokeWidth="3">
        <Path d="M251 323q12-1 20 9 2-11 16-16M300 294q9 0 15 6 3-8 12-10M214 304q7-1 12 5 2-7 9-9" />
      </G>
    </Svg>
  );
}
