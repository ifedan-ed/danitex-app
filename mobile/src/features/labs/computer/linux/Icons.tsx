// The Linux lab's drawings of the apps and files on the phone
// (web/src/complabs/linux/Icons.tsx), in Ubuntu's icon colours (Yaru).
// They keep their colours whatever the app's look, as a real screen does.
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from "react-native-svg";

import type { AppId } from "./machine";
import { svgFont } from "../palette";

export function AppIcon({ app, size = 40 }: { app: AppId; size?: number }) {
  const name = app.startsWith("app:") ? app.slice(4) : app;
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      {app === "files" ? (
        <>
          <Path d="M5 12a3 3 0 0 1 3-3h11l4 4h17a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill="#e3a25c" />
          <Path d="M5 18h38v20a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill="#f5b97a" />
        </>
      ) : null}
      {app === "terminal" ? (
        <>
          <Rect x="4" y="7" width="40" height="34" rx="5" fill="#2c2c2c" />
          <Rect x="4" y="7" width="40" height="7" rx="3" fill="#4a4a4a" />
          <Path d="M11 22l6 5-6 5" stroke="#f2f2f2" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M21 33h12" stroke="#f2f2f2" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : null}
      {app === "editor" ? (
        <>
          <Path d="M10 5h20l9 9v29H10z" fill="#f6f5f4" stroke="#9a9996" strokeWidth="1.5" />
          <Path d="M30 5v9h9" fill="#deddda" />
          <Path d="M15 21h18M15 27h18M15 33h12" stroke="#3584e4" strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : null}
      {app === "settings" ? (
        <>
          <Circle cx="24" cy="24" r="19" fill="#77767b" />
          <G fill="#deddda">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <Rect key={a} x="21.5" y="7" width="5" height="9" rx="1.5" transform={`rotate(${a} 24 24)`} />)}
          </G>
          <Circle cx="24" cy="24" r="10" fill="#deddda" />
          <Circle cx="24" cy="24" r="4.5" fill="#77767b" />
        </>
      ) : null}
      {app === "software" ? (
        <>
          <Path d="M8 16h32l-3 25H11z" fill="#e95420" />
          <Path d="M17 16a7 7 0 0 1 14 0" stroke="#e95420" strokeWidth="3" fill="none" />
          <Path d="M18 27h12M24 21v12" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : null}
      {app.startsWith("app:") ? <Installed name={name} /> : null}
    </Svg>
  );
}

// The installed apps, each a mark of its own.
function Installed({ name }: { name: string }) {
  if (/VLC/.test(name)) return (<><Path d="M24 6l12 32H12z" fill="#ff8800" /><Path d="M16 27h16l2 5H14z" fill="#fff" /><Rect x="9" y="37" width="30" height="5" rx="2" fill="#ff8800" /></>);
  if (/GNU Image/.test(name)) return (<><Circle cx="24" cy="26" r="16" fill="#8f7d6c" /><Circle cx="18" cy="22" r="3.5" fill="#fff" /><Circle cx="30" cy="22" r="3.5" fill="#fff" /><Circle cx="18" cy="22" r="1.6" fill="#222" /><Circle cx="30" cy="22" r="1.6" fill="#222" /><Path d="M17 33c4 3 10 3 14 0" stroke="#3b3027" strokeWidth="2.5" fill="none" /></>);
  if (/Inkscape/.test(name)) return (<><Path d="M24 5L8 30h32z" fill="#1c1c1c" /><Path d="M24 12l-8 13 4-2 4 6 4-6 4 2z" fill="#fff" /><Ellipse cx="24" cy="38" rx="14" ry="4" fill="#1c1c1c" /></>);
  if (/GCompris/.test(name)) return (<><Circle cx="24" cy="24" r="18" fill="#6cc04a" /><Circle cx="17" cy="20" r="4" fill="#fff" /><Circle cx="31" cy="20" r="4" fill="#fff" /><Path d="M15 30c5 5 13 5 18 0" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></>);
  if (/Stellarium/.test(name)) return (<><Circle cx="24" cy="24" r="18" fill="#1b2a52" /><Path d="M24 12l3 8h8l-6 5 2 8-7-5-7 5 2-8-6-5h8z" fill="#ffd34d" /></>);
  if (/Chess/.test(name)) return (<><Rect x="6" y="6" width="36" height="36" rx="4" fill="#deddda" /><Path d="M24 11a4 4 0 0 1 2 7l3 10h-10l3-10a4 4 0 0 1 2-7zM16 31h16v5H16z" fill="#3d3846" /></>);
  if (/Geany/.test(name)) return (<><Rect x="6" y="8" width="36" height="32" rx="4" fill="#5c8a3a" /><Path d="M14 20l-5 5 5 5M34 20l5 5-5 5M27 16l-6 18" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></>);
  if (/Writer/.test(name)) return (<><Path d="M10 5h20l9 9v29H10z" fill="#2a7fd4" /><Path d="M15 22h18M15 28h18M15 34h12" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" /></>);
  return <Rect x="8" y="8" width="32" height="32" rx="8" fill="#9a9996" />;
}

export function ShowAppsIcon({ color = "#fff" }: { color?: string }) {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {[4, 12, 20].flatMap((y) => [4, 12, 20].map((x) => <Circle key={`${x}-${y}`} cx={x} cy={y} r="2.2" fill={color} />))}
    </Svg>
  );
}

// A file or folder in Files, by its kind and name.
export function ItemIcon({ dir, name, size = 40 }: { dir: boolean; name: string; size?: number }) {
  if (dir) {
    return (
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Path d="M4 11a3 3 0 0 1 3-3h12l4 4h18a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#c7a27a" />
        <Path d="M4 17h40v22a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" fill="#e0bd93" />
      </Svg>
    );
  }
  const ext = name.includes(".") ? (name.split(".").pop() as string).toLowerCase() : "";
  const tone = ({ pdf: "#c01c28", jpg: "#2ec27e", png: "#2ec27e", mp3: "#9141ac", txt: "#5e5c64", sh: "#3d3846", deb: "#e66100", html: "#e5a50a", css: "#1c71d8", tmp: "#9a9996" } as Record<string, string>)[ext] ?? "#77767b";
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path d="M11 4h18l9 9v31H11z" fill="#fafafa" stroke="#9a9996" strokeWidth="1.5" />
      <Path d="M29 4v9h9" fill="#deddda" />
      {ext ? <Rect x="13" y="28" width="22" height="10" rx="2" fill={tone} /> : null}
      {ext ? <SvgText x="24" y="35.6" textAnchor="middle" fontSize="7.5" fontWeight="700" fill="#fff" fontFamily={svgFont}>{ext.slice(0, 4).toUpperCase()}</SvgText> : null}
    </Svg>
  );
}
