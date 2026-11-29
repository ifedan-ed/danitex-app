// What each kind of file is drawn as (web/src/complabs/files/FileIcon.tsx):
// a sheet with a coloured band and its extension; a folder is a folder; and
// the USB drive and the Recycle Bin for the places list.
import Svg, { Path, Rect, Text as SvgText } from "react-native-svg";

import { clFor, extFill, svgFont } from "../palette";
import { extensionOf, type Item } from "./fs";

// File icons are drawn only inside the labs' pretend programs (the file
// manager, the mail program, the desktop), which keep a real program's light
// look in both schemes, so they take the light drawing colours.
const cl = clFor("light");

const tone: Record<string, string> = {
  docx: "doc", txt: "txt", xlsx: "sheet", pptx: "slide", pdf: "pdf", jpg: "image", png: "image", mp3: "sound", mp4: "video", exe: "app",
};

export function FileIcon({ item, size = 28 }: { item: Pick<Item, "kind" | "name">; size?: number }) {
  if (item.kind === "folder") {
    return (
      <Svg width={size} height={size} viewBox="0 0 32 32" accessible={false}>
        <Path d="M3 8 a2 2 0 0 1 2 -2 h7 l3 3.5 h12 a2 2 0 0 1 2 2 v13 a2 2 0 0 1 -2 2 h-22 a2 2 0 0 1 -2 -2 z" fill={cl.folderBack} />
        <Path d="M3 13 h26 v11.5 a2 2 0 0 1 -2 2 h-22 a2 2 0 0 1 -2 -2 z" fill={cl.folder} />
      </Svg>
    );
  }
  const ext = extensionOf(item.name);
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessible={false}>
      <Path d="M7 3 h13 l6 6 v19 a1.5 1.5 0 0 1 -1.5 1.5 h-17.5 a1.5 1.5 0 0 1 -1.5 -1.5 v-23.5 a1.5 1.5 0 0 1 1.5 -1.5 z" fill={cl.sheet} stroke={cl.sheetEdge} strokeWidth={1} />
      <Path d="M20 3 v6 h6" fill="none" stroke={cl.sheetEdge} strokeWidth={1} />
      {/* White letters on the coloured band, as a real file manager draws them. */}
      <Rect x="3" y="15" width="21" height="10" rx="2" fill={extFill[tone[ext] ?? "other"]} />
      <SvgText x="13.5" y="22.6" textAnchor="middle" fontFamily={svgFont} fontSize="6.5" fontWeight="700" fill="#ffffff">{ext.slice(0, 4).toUpperCase()}</SvgText>
    </Svg>
  );
}

export function DriveIcon({ kind, size = 24 }: { kind: "usb" | "bin"; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessible={false}>
      {kind === "usb" ? (
        <>
          <Rect x="11" y="3" width="10" height="8" rx="1" fill={cl.metal} stroke={cl.outline} strokeWidth={1} />
          <Rect x="8" y="10" width="16" height="19" rx="3" fill={cl.chip} />
          <Rect x="13.5" y="5.5" width="2" height="2.5" fill={cl.dark} /><Rect x="17" y="5.5" width="2" height="2.5" fill={cl.dark} />
        </>
      ) : (
        <>
          <Path d="M8 10 h16 l-1.5 18 a1.5 1.5 0 0 1 -1.5 1.4 h-10 a1.5 1.5 0 0 1 -1.5 -1.4 z" fill={cl.metal} stroke={cl.outline} strokeWidth={1} />
          <Rect x="6" y="6.5" width="20" height="3.5" rx="1.2" fill={cl.outline} />
          <Rect x="13" y="4" width="6" height="3" rx="1" fill={cl.outline} />
          <Path d="M13 14 v11 M16 14 v11 M19 14 v11" stroke={cl.outline} strokeWidth={1.4} strokeLinecap="round" />
        </>
      )}
    </Svg>
  );
}
