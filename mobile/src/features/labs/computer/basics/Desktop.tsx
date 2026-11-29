// The desktop on a drawn screen (web/src/complabs/basics/Desktop.tsx),
// worked by a finger. A touch screen has no mouse, so each of the mouse's
// four moves has the finger's own: a tap is a click, two quick taps a
// double-click, a press held still the right button, and a press that
// moves a drag. The lab says which move was made after each, with the
// mouse's name for it, because the examination and a computer room ask for
// the mouse's. Everything the desktop then does is desk.ts, the website's.
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent, type LayoutRectangle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { Icon } from "@/components/Icon";
import { Button, tap } from "@/components/ui";
import { makeStyles, palettes } from "@/lib/theme";
import { useLabText } from "../LabFrame";
import { DriveIcon, FileIcon } from "../files/FileIcon";
import {
  activeWindow, answer, appName, canDelete, close, cutPower, drop, focus, itemOf, launch, maximise, menuFor, minimise, on, open, power, remove, save, select, taskbar, toggleStart, type, wake,
  type AppId, type Desk, type Item, type Win,
} from "./desk";

const DOUBLE_MS = 500;
const HOLD_MS = 550;
// A finger that has moved this far is dragging, not tapping.
const SLOP = 8;
const order: readonly AppId[] = ["notes", "calculator", "paint"];
const HEIGHT = 470;
// Windows open below the two rows of icons, so that an icon can still be
// reached (to drag, to open) while a window is on the screen.
const BAR = 44;
// The pretend desktop is a real computer's screen, with its own colours: its
// menus, dialogs and windows stay in the light look of real software in
// either scheme, so their colours are the light palette's, fixed. Only the
// line under the screen, the lab's own words, follows the scheme.
const colors = palettes.light;

function AppArt({ app }: { app: AppId }) {
  return (
    <Svg width={34} height={34} viewBox="0 0 32 32" accessible={false}>
      {app === "notes" ? (
        <><Rect x="6" y="3" width="20" height="26" rx="2" fill="#fff" stroke="#9aa6ad" /><Path d="M10 10h12M10 15h12M10 20h8" stroke="#6b7780" strokeWidth={1.6} /></>
      ) : app === "calculator" ? (
        <>
          <Rect x="7" y="3" width="18" height="26" rx="3" fill="#37474f" /><Rect x="10" y="6" width="12" height="6" rx="1" fill="#cfe8d8" />
          {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => <Rect key={`${r}${c}`} x={10 + c * 4.5} y={15 + r * 4.3} width="3" height="3" rx=".6" fill="#dfe6ea" />))}
        </>
      ) : (
        <>
          <Path d="M16 4c8 0 12 5 12 10 0 4-3 5-6 5-2 0-3 1-3 3 0 3-1 6-5 6C8 28 4 23 4 16S9 4 16 4z" fill="#f1e3c8" stroke="#b79b6a" />
          <Circle cx="11" cy="12" r="2" fill="#e5735f" /><Circle cx="17" cy="9" r="2" fill="#f2c14e" /><Circle cx="22" cy="13" r="2" fill="#4fa3e0" /><Circle cx="10" cy="19" r="2" fill="#7cc47f" />
        </>
      )}
    </Svg>
  );
}

function ItemArt({ item }: { item: Item }) {
  if (item.kind === "app") return <AppArt app={item.app as AppId} />;
  if (item.kind === "bin") return <DriveIcon kind="bin" size={34} />;
  return <FileIcon item={{ kind: item.kind === "folder" ? "folder" : "file", name: item.name }} size={34} />;
}

type Press = { id: string; x: number; y: number; moved: boolean; held: boolean; timer: ReturnType<typeof setTimeout> | undefined };

export function Desktop({ desk, onChange, locked }: { desk: Desk; onChange: (d: Desk) => void; locked?: boolean }) {
  const [said, setSaid] = useState("");
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const press = useRef<Press | null>(null);
  const lastTap = useRef<{ id: string; at: number } | null>(null);
  // Where each icon lies on the desktop, to know what a dragged one was let go over.
  const places = useRef<Record<string, LayoutRectangle>>({});
  const act = (next: Desk, says = "") => { if (!locked) { onChange(next); setSaid(says); } };
  const active = activeWindow(desk);
  const t = useLabText();
  const words = useSaid();

  const down = (e: GestureResponderEvent, id: string) => {
    const p: Press = { id, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, moved: false, held: false, timer: undefined };
    p.timer = setTimeout(() => {
      if (press.current === p && !p.moved) {
        p.held = true;
        tap();
        act(menuFor(desk, id), "That was a press and hold: on a touch screen it does what the right mouse button does. A menu of what can be done with this item.");
      }
    }, HOLD_MS);
    press.current = p;
  };
  const move = (e: GestureResponderEvent) => {
    const p = press.current;
    if (!p || p.held) return;
    const dx = e.nativeEvent.pageX - p.x;
    const dy = e.nativeEvent.pageY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < SLOP) return;
    p.moved = true;
    clearTimeout(p.timer);
    setDrag({ id: p.id, dx, dy });
  };
  const cancel = () => { clearTimeout(press.current?.timer); press.current = null; setDrag(null); };
  const up = (e: GestureResponderEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    setDrag(null);
    if (p.held) return;
    const item = itemOf(desk, p.id) as Item;
    if (p.moved) {
      // The icon whose place the middle of the dragged one was let go over.
      const from = places.current[p.id];
      const x = (from?.x ?? 0) + (from?.width ?? 0) / 2 + e.nativeEvent.pageX - p.x;
      const y = (from?.y ?? 0) + (from?.height ?? 0) / 2 + e.nativeEvent.pageY - p.y;
      const under = Object.entries(places.current).find(([id, r]) => id !== p.id && itemOf(desk, id)?.at === "desktop" && x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height)?.[0];
      const next = under ? drop(desk, p.id, under) : desk;
      const target = under ? itemOf(desk, under) : undefined;
      act(next, next !== desk ? `That was a drag: ${item.name} was dropped on ${target?.name}.` : under ? `${item.name} cannot be dropped on ${target?.name}.` : "That was a drag. Let go over a folder or the Recycle Bin to put the item there.");
      return;
    }
    // The touch's own time, as the phone stamped it: two taps are told from one by when the finger left.
    const now = e.nativeEvent.timestamp;
    const twice = lastTap.current?.id === p.id && now - lastTap.current.at < DOUBLE_MS;
    lastTap.current = twice ? null : { id: p.id, at: now };
    if (twice) act(open(desk, p.id), item.app ? `That was two quick taps, a double-click: ${item.name} opens.` : `That was a double-click. ${item.name} would open in its own window: that is practised in Files and folders.`);
    else act(select(desk, p.id), `That was one tap, a click: ${item.name} is selected, not opened.`);
  };

  if (desk.power !== "on") {
    const lost = desk.lost.length > 0 ? ` Unsaved work was lost: ${desk.lost.join(", ")}.` : "";
    return (
      <View style={{ gap: 8 }}>
        <View style={[st.screen, st.off]} accessibilityLabel="The screen" testID="desk-off">
          <Text style={st.offText}>
            {desk.power === "off" ? `The computer was shut down properly: every program was closed first, then the power went off.${lost}` : null}
            {desk.power === "restarted" ? "The computer has restarted: it shut down and booted again without the power being switched off." : null}
            {desk.power === "asleep" ? "The computer is asleep. The open work is held in RAM on a little power." : null}
            {desk.power === "cut" ? `The power was cut. Nothing was closed and nothing was saved.${lost}` : null}
          </Text>
          {!locked ? <Button icon="zap" label={desk.power === "asleep" ? "Wake it" : "Switch on"} onPress={() => act(wake(desk))} testID="desk-wake" /> : null}
        </View>
      </View>
    );
  }

  const menuItem = desk.menu ? itemOf(desk, desk.menu) : undefined;
  return (
    <View style={{ gap: 8 }}>
      <View style={st.screen} accessibilityLabel="The desktop" testID="desk">
        <View style={st.icons}>
          {on(desk, "desktop").map((item) => {
            const inside = item.id === "pictures" ? on(desk, "pictures").length : item.kind === "bin" ? on(desk, "bin").length : 0;
            const dragged = drag?.id === item.id;
            return (
              <View key={item.id} testID={`icon-${item.id}`}
                onLayout={(e) => { places.current[item.id] = e.nativeEvent.layout; }}
                // The finger is this icon's from the first touch to the last:
                // the page behind must not scroll away with a drag.
                onStartShouldSetResponder={() => !locked} onResponderTerminationRequest={() => false}
                onResponderGrant={(e) => down(e, item.id)} onResponderMove={move} onResponderRelease={up} onResponderTerminate={cancel}
                accessible accessibilityRole="button" accessibilityState={{ selected: desk.selected === item.id }}
                accessibilityLabel={`${item.name}${inside ? `, ${inside} inside` : ""}`}
                accessibilityHint="Tap to select, tap twice to open, press and hold for its menu, drag to move"
                style={[st.icon, desk.selected === item.id && st.iconOn, dragged && { transform: [{ translateX: drag.dx }, { translateY: drag.dy }], zIndex: 30, opacity: 0.85 }]}>
                <ItemArt item={item} />
                <Text style={st.iconName} numberOfLines={2}>{item.name}</Text>
                {inside > 0 ? <View style={st.count}><Text style={st.countText}>{inside}</Text></View> : null}
              </View>
            );
          })}
        </View>
        {order.map((app, i) => {
          const w = desk.windows.find((x) => x.app === app);
          if (!w || w.state === "min") return null;
          return <Window key={app} w={w} index={i} z={desk.windows.indexOf(w)} active={active?.app === app} desk={desk} act={act} locked={locked} />;
        })}
        {menuItem ? (
          <View style={st.menu} accessibilityRole="menu" accessibilityLabel={`Menu for ${menuItem.name}`}>
            <Text style={st.menuFor} numberOfLines={1}>{menuItem.name}</Text>
            <MenuItem label="Open" onPress={() => act(open(desk, menuItem.id))} testID="menu-open" />
            <MenuItem label="Delete" disabled={!canDelete(menuItem)} onPress={() => act(remove(desk, menuItem.id), `${menuItem.name} has gone to the Recycle Bin.`)} testID="menu-delete" />
            <MenuItem label="Close this menu" onPress={() => act(select(desk, menuItem.id))} testID="menu-close" />
          </View>
        ) : null}
        {desk.asks ? (
          <View style={st.ask} accessibilityRole="alert" accessibilityLabel={desk.asks.kind === "close" ? "Save changes?" : "Unsaved work"}>
            {desk.asks.kind === "close" ? (
              <>
                <Text style={st.askText}>{`Do you want to save the changes to ${appName[desk.asks.app]}?`}</Text>
                <View style={t.actions}>
                  <Button small kind="primary" label="Save" onPress={() => act(answer(desk, "save"), "Saved, then closed.")} testID="ask-save" />
                  <Button small label="Don’t save" onPress={() => act(answer(desk, "discard"), "Closed without saving: that work is gone.")} testID="ask-discard" />
                  <Button small label="Cancel" onPress={() => act(answer(desk, "cancel"))} testID="ask-cancel" />
                </View>
              </>
            ) : (
              <>
                <Text style={st.askText}>{`${desk.windows.filter((w) => w.unsaved).map((w) => appName[w.app]).join(", ")} has unsaved work. If the computer shuts down now, that work will be lost.`}</Text>
                <View style={t.actions}>
                  <Button small kind="danger" label="Shut down anyway" onPress={() => act(answer(desk, "discard"))} testID="ask-discard" />
                  <Button small label="Cancel" onPress={() => act(answer(desk, "cancel"), "Cancelled. Save the work, then shut down.")} testID="ask-cancel" />
                </View>
              </>
            )}
          </View>
        ) : null}
        {desk.start ? (
          <View style={st.start} accessibilityRole="menu" accessibilityLabel="Start menu">
            <Text style={st.startHead}>Programs</Text>
            {order.map((app) => <MenuItem key={app} label={appName[app]} onPress={() => act(launch(desk, app), `${appName[app]} opens from the Start menu.`)} testID={`start-${app}`} />)}
            <Text style={st.startHead}>Power</Text>
            <MenuItem label="Sleep" onPress={() => act(power(desk, "asleep"))} testID="start-sleep" />
            <MenuItem label="Restart" onPress={() => act(power(desk, "restarted"))} testID="start-restart" />
            <MenuItem label="Shut down" onPress={() => act(power(desk, "off"))} testID="start-shutdown" />
          </View>
        ) : null}
        <View style={st.bar} accessibilityRole="toolbar" accessibilityLabel="Taskbar">
          <Pressable style={[st.startBtn, desk.start && st.taskOn]} onPress={() => { tap(); act(toggleStart(desk)); }} accessibilityRole="button" accessibilityState={{ expanded: desk.start }} testID="desk-start">
            <View style={st.logo} /><Text style={st.barText}>Start</Text>
          </Pressable>
          {order.map((app) => {
            const w = desk.windows.find((x) => x.app === app);
            if (!w) return null;
            return (
              <Pressable key={app} style={[st.task, active?.app === app && st.taskOn]} onPress={() => { tap(); act(taskbar(desk, app)); }} testID={`task-${app}`}
                accessibilityRole="button" accessibilityLabel={`${appName[app]} on the taskbar${w.state === "min" ? " (minimised)" : ""}`}>
                <Text style={st.barText} numberOfLines={1}>{appName[app]}</Text>
              </Pressable>
            );
          })}
          <Text style={st.clock}>10:42</Text>
        </View>
      </View>
      <Text style={words.said} accessibilityLiveRegion="polite" testID="desk-said">{said || (locked ? "" : "One tap is a click, two quick taps a double-click, press and hold is the right button, and a press that moves is a drag.")}</Text>
      {!locked ? <Button small icon="zap" label="Hold the power button down (cuts the power)" onPress={() => act(cutPower(desk))} testID="desk-cut" /> : null}
    </View>
  );
}

function MenuItem({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} style={({ pressed }) => [st.menuItem, pressed && { backgroundColor: colors.primarySoft }]}
      accessibilityRole="menuitem" accessibilityState={{ disabled: !!disabled }} testID={testID}>
      <Text style={[st.menuText, disabled && { color: colors.subtle }]}>{label}</Text>
    </Pressable>
  );
}

function Window({ w, index, z, active, desk, act, locked }: { w: Win; index: number; z: number; active: boolean; desk: Desk; act: (d: Desk, says?: string) => void; locked?: boolean }) {
  const name = appName[w.app];
  const max = w.state === "max";
  return (
    // A touch anywhere on a window that is behind brings it to the front, as a click does.
    <View style={[st.win, max ? st.winMax : { left: 14 + index * 26, top: 178 + index * 26 }, { zIndex: 5 + z }, active && st.winActive]}
      onStartShouldSetResponderCapture={() => { if (!active) act(focus(desk, w.app), `${name} comes to the front.`); return false; }}
      accessibilityLabel={`${name} window${max ? ", maximised" : ""}${active ? ", in front" : ""}`} testID={`win-${w.app}`}>
      <View style={[st.winBar, active && st.winBarActive]}>
        <Text style={st.winTitle} numberOfLines={1}>{name}{w.unsaved ? " (not saved)" : ""}</Text>
        <WinButton label={`Minimise ${name}`} testID={`win-${w.app}-min`} onPress={() => act(minimise(desk, w.app), `${name} is minimised: still running, on the taskbar.`)}><View style={st.glyphMin} /></WinButton>
        <WinButton label={max ? `Restore ${name} down` : `Maximise ${name}`} testID={`win-${w.app}-max`}
          onPress={() => act(maximise(desk, w.app), max ? `${name} is restored to its ordinary size.` : `${name} is maximised: it fills the screen.`)}><View style={st.glyphMax} /></WinButton>
        <WinButton label={`Close ${name}`} testID={`win-${w.app}-close`} danger onPress={() => act(close(desk, w.app), w.unsaved ? "" : `${name} is closed.`)}><Icon name="x" size={16} color="#fff" /></WinButton>
      </View>
      <View style={st.winBody}>
        {w.app === "notes" ? (
          <>
            <Button small kind="outline" icon="download" label="Save" disabled={locked} onPress={() => act(save(desk, "notes"), "Saved: the work is now on the disk.")} testID="notes-save" style={{ alignSelf: "flex-start" }} />
            <TextInput value={w.text} editable={!locked} multiline onChangeText={(text) => act(type(desk, text))} style={st.notes} textAlignVertical="top"
              accessibilityLabel="Notes text" testID="notes-text" />
          </>
        ) : null}
        {w.app === "calculator" ? (
          <View style={st.calc} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Text style={st.calcGlass}>0</Text>
            <View style={st.calcKeys}>{["7", "8", "9", "÷", "4", "5", "6", "×", "1", "2", "3", "−", "0", ".", "=", "+"].map((k) => <Text key={k} style={st.calcKey}>{k}</Text>)}</View>
          </View>
        ) : null}
        {w.app === "paint" ? (
          <Svg width="100%" height={max ? 200 : 96} viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice" accessible={false}>
            <Rect width="200" height="120" fill="#fff" /><Circle cx="150" cy="34" r="18" fill="#f2c14e" />
            <Path d="M0 96 Q50 60 100 92 T200 84 V120 H0z" fill="#7cc47f" /><Path d="M40 92 l22 -34 l22 34z" fill="#8a6a4a" />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

function WinButton({ label, onPress, danger, children, testID }: { label: string; onPress: () => void; danger?: boolean; children: React.ReactNode; testID: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} hitSlop={4} style={[st.winBtn, danger && { backgroundColor: "#c9453a" }]} accessibilityRole="button" accessibilityLabel={label} testID={testID}>
      {children}
    </Pressable>
  );
}

const st = StyleSheet.create({
  screen: { height: HEIGHT, borderRadius: 12, borderWidth: 3, borderColor: "#2a3238", backgroundColor: "#2f6f8f", overflow: "hidden" },
  off: { backgroundColor: "#14191c", alignItems: "center", justifyContent: "center", gap: 14, padding: 20 },
  offText: { color: "#e6ecef", fontSize: 15, lineHeight: 22, textAlign: "center" },
  icons: { flexDirection: "row", flexWrap: "wrap", padding: 6, gap: 2 },
  icon: { width: 76, height: 84, alignItems: "center", justifyContent: "flex-start", paddingTop: 6, gap: 3, borderRadius: 8, borderWidth: 1, borderColor: "transparent" },
  iconOn: { backgroundColor: "rgba(255,255,255,0.28)", borderColor: "rgba(255,255,255,0.7)" },
  iconName: { color: "#fff", fontSize: 11.5, lineHeight: 14, textAlign: "center", fontWeight: "600", textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 2, textShadowOffset: { width: 0, height: 1 } },
  count: { position: "absolute", top: 2, right: 10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  countText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  menu: { position: "absolute", left: 40, top: 70, width: 190, zIndex: 40, backgroundColor: colors.card, borderRadius: 8, borderWidth: 1, borderColor: colors.borderStrong, paddingVertical: 4, elevation: 6 },
  menuFor: { color: colors.subtle, fontSize: 12, fontWeight: "700", paddingHorizontal: 12, paddingVertical: 4 },
  menuItem: { minHeight: 44, justifyContent: "center", paddingHorizontal: 12 },
  menuText: { color: colors.text, fontSize: 15 },
  ask: { position: "absolute", left: 16, right: 16, top: 120, zIndex: 50, backgroundColor: colors.card, borderRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, padding: 14, gap: 12, elevation: 8 },
  askText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  start: { position: "absolute", left: 0, bottom: BAR, width: 190, zIndex: 45, backgroundColor: colors.card, borderTopRightRadius: 10, borderWidth: 1, borderColor: colors.borderStrong, paddingVertical: 4, elevation: 6 },
  startHead: { color: colors.subtle, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, height: BAR, zIndex: 44, backgroundColor: "#1d252b", flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 4 },
  startBtn: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 10, borderRadius: 6 },
  logo: { width: 14, height: 14, borderRadius: 3, backgroundColor: "#4fa3e0" },
  task: { flexShrink: 1, height: 36, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.08)" },
  taskOn: { backgroundColor: "rgba(255,255,255,0.26)" },
  barText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  clock: { marginLeft: "auto", color: "#cfd8dc", fontSize: 12, paddingRight: 6 },
  win: { position: "absolute", width: 236, backgroundColor: colors.card, borderRadius: 8, borderWidth: 1, borderColor: "#59666e", overflow: "hidden", elevation: 4 },
  winMax: { left: 0, top: 0, right: 0, bottom: BAR, width: undefined, borderRadius: 0 },
  winActive: { borderColor: "#1f4f7a" },
  winBar: { flexDirection: "row", alignItems: "center", height: 38, paddingLeft: 10, gap: 2, backgroundColor: "#7d8a92" },
  winBarActive: { backgroundColor: "#2b62b5" },
  winTitle: { flex: 1, color: "#fff", fontSize: 13.5, fontWeight: "700" },
  winBtn: { width: 36, height: 38, alignItems: "center", justifyContent: "center" },
  glyphMin: { width: 12, height: 2, backgroundColor: "#fff", marginTop: 8 },
  glyphMax: { width: 11, height: 11, borderWidth: 1.5, borderColor: "#fff" },
  winBody: { padding: 8, gap: 8, flexGrow: 1 },
  notes: { minHeight: 54, flexGrow: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 6, padding: 8, fontSize: 14, color: colors.text, backgroundColor: "#fff" },
  calc: { gap: 6 },
  calcGlass: { backgroundColor: "#cfe8d8", borderRadius: 4, textAlign: "right", paddingHorizontal: 8, paddingVertical: 4, fontSize: 16, color: colors.text },
  calcKeys: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  calcKey: { width: 48, height: 24, borderRadius: 4, backgroundColor: colors.well, textAlign: "center", lineHeight: 24, fontSize: 13, color: colors.text, overflow: "hidden" },
});

const useSaid = makeStyles((c) => ({
  said: { color: c.muted, fontSize: 14, lineHeight: 20, minHeight: 40 },
}));
