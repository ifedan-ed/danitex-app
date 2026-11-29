// The whole screen of the lab's Ubuntu computer on the phone
// (web/src/complabs/linux/Ubuntu.tsx): GNOME's top bar, the dock (along the
// bottom, where a narrow screen has room for it), the Activities overview
// and the app grid, the window in front filling the screen, and over them
// the lock screen, the power dialogs and the "Authentication Required"
// box. What a mouse's right-click opens, a finger opens by pressing and
// holding. It keeps only what is open for a moment (a menu, a dialog);
// everything that lasts is the machine's.
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { tap } from "@/components/ui";
import { authOk, lock, restartNow, unlock } from "./actions";
import { EditorApp } from "./EditorApp";
import { FilesApp } from "./FilesApp";
import { AppIcon, ShowAppsIcon } from "./Icons";
import { ACCENT, Box, Btn, Field, kit, lookOf, type Look } from "./kit";
import {
  appName, closeWin, focusWin, front, goWorkspace, minimise, moveToWorkspace, openApp, pin, showView, toggleMax, unpin, workspaces,
  type AppId, type Desk, type Machine,
} from "./machine";
import { installedApps, restartNeeded } from "./packages";
import { promptOf } from "./shell";
import { SettingsApp } from "./SettingsApp";
import { SoftwareApp } from "./SoftwareApp";
import { TerminalApp } from "./TerminalApp";

type Menu = { kind: "dock"; app: AppId } | { kind: "win"; id: number } | { kind: "system" } | null;
const LAB_APPS: readonly AppId[] = ["files", "terminal", "editor", "settings", "software"];
const SCREEN_HEIGHT = 580;

// The lab's clock begins on Sunday 15 November (machine.ts, `now`).
function timeOf(now: number, h24: boolean): string {
  const t = ((now % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const mm = String(t % 60).padStart(2, "0");
  return h24 ? `${String(h).padStart(2, "0")}:${mm}` : `${h % 12 || 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}
function clock(now: number, h24: boolean): string {
  const days = Math.floor(now / 1440);
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][((days % 7) + 7) % 7];
  return `${wd} ${15 + days} Nov ${timeOf(now, h24)}`;
}

export function Ubuntu({ m, onChange, locked }: { m: Machine; onChange: (m: Machine) => void; locked: boolean }) {
  const [menu, setMenu] = useState<Menu>(null);
  const [auth, setAuth] = useState<{ then: (m: Machine) => Machine; typed: string; wrong: boolean } | null>(null);
  const [power, setPower] = useState<"restart" | "off" | null>(null);
  const [off, setOff] = useState(false);
  const d = m.desk;
  const look = lookOf(m.settings);
  const set = (desk: Desk) => { if (!locked) onChange({ ...m, desk }); };
  const apps: AppId[] = [...LAB_APPS, ...installedApps(m.pkgs).map((o) => `app:${o.app}` as AppId).filter((a, i, all) => all.indexOf(a) === i)];
  const running = d.wins.map((w) => w.app);
  const dock = [...d.dock.filter((a) => apps.includes(a)), ...running.filter((a) => !d.dock.includes(a))];
  const w = front(d);
  const shown = w && w.ws === d.ws && !w.min ? w : undefined;
  const askAuth = (then: (m: Machine) => Machine) => { if (!locked) setAuth({ then, typed: "", wrong: false }); };

  if (off) {
    return (
      <View style={[st.screen, st.off]} accessibilityLabel="Ubuntu computer">
        <Pressable style={st.powerOn} disabled={locked} onPress={() => { setOff(false); onChange(restartNow(m)); }} accessibilityRole="button" accessibilityLabel="Power button" testID="power-on">
          <Text style={{ color: "#9a9996", fontSize: 26 }}>⏻</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={st.screen} accessibilityLabel="Ubuntu computer" testID="ubuntu">
      <View style={st.top}>
        <Pressable onPress={() => { tap(); set(showView(d, d.view === "desktop" ? "overview" : "desktop")); }} disabled={locked} style={[st.activities, d.view !== "desktop" && st.pressed]}
          accessibilityRole="button" accessibilityLabel="Activities" accessibilityState={{ selected: d.view !== "desktop" }} testID="activities">
          {Array.from({ length: workspaces(d) }, (_, i) => <View key={i} style={[st.pip, i === d.ws && st.pipHere]} />)}
        </Pressable>
        <Text style={st.clock} testID="clock">{clock(m.now, m.settings.clock24)}</Text>
        <Pressable onPress={() => setMenu(menu?.kind === "system" ? null : { kind: "system" })} disabled={locked} style={st.sysbtn} accessibilityRole="button" accessibilityLabel="System menu" testID="system-menu">
          <Text style={st.topText}>▾ ⏻</Text>
          {restartNeeded(m.pkgs) ? <View style={st.dot} accessibilityLabel="Restart required" /> : null}
        </Pressable>
      </View>
      <View style={st.work}>
        {shown ? (
          <View style={[st.win, { backgroundColor: look.bg }]} accessibilityLabel={appName(shown.app)} testID={`win-${shown.app}`}>
            <View style={[st.bar, { backgroundColor: look.head, borderColor: look.border }]}>
              <WinBtn label="⋮" a11y="Window menu" look={look} onPress={() => setMenu(menu?.kind === "win" ? null : { kind: "win", id: shown.id })} disabled={locked} testID="win-menu" />
              <Text style={[st.title, { color: look.fg }]} numberOfLines={1}>{titleOf(shown.app, m)}</Text>
              <WinBtn label="–" a11y="Minimise" look={look} onPress={() => set(minimise(d, shown.id))} disabled={locked} testID="win-min" />
              <WinBtn label={shown.max ? "❐" : "□"} a11y={shown.max ? "Restore" : "Maximise"} look={look} onPress={() => set(toggleMax(d, shown.id))} disabled={locked} testID="win-max" />
              <WinBtn label="×" a11y="Close" look={look} onPress={() => set(closeWin(d, shown.id))} disabled={locked} testID="win-close" />
            </View>
            <View style={{ flex: 1 }}>{content(shown.app, m, onChange, locked, askAuth, look)}</View>
          </View>
        ) : null}
        {d.view !== "desktop" ? <Overview m={m} apps={apps} locked={locked} set={set} /> : null}
        {menu?.kind === "win" && d.wins.some((x) => x.id === menu.id) ? (
          <View style={[st.menu, { top: 44, left: 8 }]} accessibilityLabel="Window menu">
            <Item label="Minimise" onPress={() => { set(minimise(d, menu.id)); setMenu(null); }} />
            <Item label={d.wins.find((x) => x.id === menu.id)?.max ? "Restore" : "Maximise"} onPress={() => { set(toggleMax(d, menu.id)); setMenu(null); }} />
            <Item label="Move to Workspace Left" disabled={d.ws === 0} onPress={() => { set(moveToWorkspace(d, menu.id, d.ws - 1)); setMenu(null); }} />
            <Item label="Move to Workspace Right" onPress={() => { set(moveToWorkspace(d, menu.id, d.ws + 1)); setMenu(null); }} />
            <Item label="Close" onPress={() => { set(closeWin(d, menu.id)); setMenu(null); }} />
          </View>
        ) : null}
        {menu?.kind === "dock" ? (
          <View style={[st.menu, { bottom: 6, left: 8 }]} accessibilityLabel={`${appName(menu.app)} menu`}>
            {d.dock.includes(menu.app)
              ? <Item label="Unpin" onPress={() => { set(unpin(d, menu.app)); setMenu(null); }} />
              : <Item label="Pin to Dash" onPress={() => { set(pin(d, menu.app)); setMenu(null); }} />}
            {running.includes(menu.app) ? <Item label="Quit" onPress={() => { const x = d.wins.find((y) => y.app === menu.app); if (x) set(closeWin(d, x.id)); setMenu(null); }} /> : null}
          </View>
        ) : null}
        {menu?.kind === "system" ? (
          <View style={[st.menu, { top: 4, right: 8 }]} accessibilityLabel="System">
            <Item label="Lock" onPress={() => { setMenu(null); onChange(lock(m)); }} />
            <Item label="Restart…" onPress={() => { setMenu(null); setPower("restart"); }} />
            <Item label="Power Off…" onPress={() => { setMenu(null); setPower("off"); }} />
          </View>
        ) : null}
      </View>
      {/* The dock hides itself only on a wide screen; along a phone's
          bottom edge it stays, since there is no pointer to bring it back. */}
      <ScrollView horizontal style={st.dock} contentContainerStyle={st.dockRow} showsHorizontalScrollIndicator={false} accessibilityLabel="Dock">
        {dock.map((a) => (
          <Pressable key={a} onPress={() => { tap(); setMenu(null); set(openApp(d, a)); }} onLongPress={() => setMenu({ kind: "dock", app: a })} disabled={locked}
            style={({ pressed }) => [st.dockBtn, pressed && st.pressed]} accessibilityRole="button" accessibilityLabel={appName(a)} testID={`dock-${a}`}>
            <AppIcon app={a} size={32} />
            {running.includes(a) ? <View style={st.running} /> : null}
          </Pressable>
        ))}
        <View style={st.sep} />
        <Pressable onPress={() => { tap(); set(showView(d, d.view === "apps" ? "desktop" : "apps")); }} disabled={locked} style={[st.dockBtn, d.view === "apps" && st.pressed]}
          accessibilityRole="button" accessibilityLabel="Show Apps" testID="show-apps">
          <ShowAppsIcon />
        </Pressable>
      </ScrollView>
      {power ? (
        <Box title={power === "restart" ? "Restart" : "Power Off"} look={look}>
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => setPower(null)} />
            <Btn look={look} kind="destructive" label={power === "restart" ? "Restart" : "Power Off"} testID="power-ok"
              onPress={() => { const p = power; setPower(null); if (p === "off") setOff(true); else onChange(restartNow(m)); }} />
          </View>
        </Box>
      ) : null}
      {auth ? (
        <Box title="Authentication Required" look={look} testID="auth">
          <Text style={{ color: look.dim, textAlign: "center" }}>{m.users.find((u) => u.username === m.user)?.name}</Text>
          <Field label="Password" look={look} value={auth.typed} secureTextEntry autoFocus onChangeText={(v) => setAuth({ ...auth, typed: v, wrong: false })} testID="auth-password" />
          {auth.wrong ? <Text style={kit.err} accessibilityRole="alert">Sorry, that didn’t work. Please try again.</Text> : null}
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => setAuth(null)} />
            <Btn look={look} kind="suggested" label="Authenticate" testID="auth-ok" onPress={() => {
              if (!authOk(m, auth.typed)) { setAuth({ ...auth, typed: "", wrong: true }); return; }
              const then = auth.then;
              setAuth(null);
              onChange(then(m));
            }} />
          </View>
        </Box>
      ) : null}
      {m.locked ? <LockScreen m={m} onChange={onChange} locked={locked} /> : null}
    </View>
  );
}

function titleOf(app: AppId, m: Machine): string {
  if (app === "terminal") return promptOf(m).replace(/\$ $/, "");
  if (app === "files") return m.files.at === `/home/${m.user}` ? "Home" : m.files.at.split("/").pop() || "/";
  return appName(app);
}

function WinBtn({ label, a11y, look, onPress, disabled, testID }: { label: string; a11y: string; look: Look; onPress: () => void; disabled: boolean; testID: string }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} style={[st.winBtn, { backgroundColor: label === "⋮" ? "transparent" : look.btn }]} accessibilityRole="button" accessibilityLabel={a11y} testID={testID}>
      <Text style={{ color: look.fg, fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

function Item({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} disabled={disabled} style={({ pressed }) => [st.item, pressed && st.pressed]} accessibilityRole="menuitem" testID={`menu-${label}`}>
      <Text style={{ color: disabled ? "#8a8987" : "#fff", fontSize: 14.5 }}>{label}</Text>
    </Pressable>
  );
}

function content(app: AppId, m: Machine, onChange: (m: Machine) => void, locked: boolean, auth: (then: (m: Machine) => Machine) => void, look: Look): ReactNode {
  switch (app) {
    case "terminal": return <TerminalApp m={m} onChange={onChange} locked={locked} />;
    case "files": return <FilesApp m={m} onChange={onChange} locked={locked} look={look} />;
    case "settings": return <SettingsApp m={m} onChange={onChange} locked={locked} auth={auth} look={look} />;
    case "software": return <SoftwareApp m={m} onChange={onChange} locked={locked} auth={auth} look={look} />;
    case "editor": return <EditorApp m={m} onChange={onChange} locked={locked} look={look} />;
    default: return <View style={st.plain}><AppIcon app={app} size={88} /><Text style={{ color: look.fg, fontSize: 18, fontWeight: "700" }}>{appName(app)}</Text></View>;
  }
}

// Activities: the search box, the workspaces and this workspace's windows;
// or, from Show Apps, every app.
function Overview({ m, apps, locked, set }: { m: Machine; apps: readonly AppId[]; locked: boolean; set: (d: Desk) => void }) {
  const d = m.desk;
  const q = d.search.trim().toLowerCase();
  const found = q ? apps.filter((a) => appName(a).toLowerCase().includes(q) || (a === "terminal" && /^(term|shell|command|bash)/.test(q))) : null;
  const list = found ?? (d.view === "apps" ? apps : null);
  return (
    <ScrollView style={st.overview} contentContainerStyle={st.overviewIn} keyboardShouldPersistTaps="handled" nestedScrollEnabled accessibilityLabel={d.view === "apps" ? "App grid" : "Activities overview"}>
      <TextInput value={d.search} onChangeText={(v) => set({ ...d, search: v })} editable={!locked} placeholder="Type to search" placeholderTextColor="rgba(255,255,255,0.6)"
        onSubmitEditing={() => { if (found && found[0]) set(openApp(d, found[0])); }} autoCapitalize="none" autoCorrect={false} style={st.search} accessibilityLabel="Type to search" testID="overview-search" />
      {list ? (
        <View style={st.grid} accessibilityLabel={found ? "Search results" : "Apps"}>
          {list.map((a) => (
            <Pressable key={a} onPress={() => { tap(); set(openApp(d, a)); }} disabled={locked} style={({ pressed }) => [st.gridItem, pressed && st.pressed]} accessibilityRole="button" accessibilityLabel={appName(a)} testID={`grid-${a}`}>
              <AppIcon app={a} size={44} />
              <Text style={st.gridText} numberOfLines={2}>{appName(a)}</Text>
            </Pressable>
          ))}
          {found && found.length === 0 ? <Text style={st.gridText}>No results.</Text> : null}
        </View>
      ) : (
        <>
          <View style={st.spaces} accessibilityLabel="Workspaces">
            {Array.from({ length: workspaces(d) }, (_, i) => (
              <Pressable key={i} onPress={() => set({ ...goWorkspace(d, i), view: "overview" })} disabled={locked} style={[st.space, i === d.ws && { borderColor: "#fff" }]}
                accessibilityRole="button" accessibilityLabel={`Workspace ${i + 1}`} accessibilityState={{ selected: i === d.ws }} testID={`ws-${i + 1}`}>
                {d.wins.filter((x) => x.ws === i).map((x) => <AppIcon key={x.id} app={x.app} size={16} />)}
              </Pressable>
            ))}
          </View>
          <View style={st.grid} accessibilityLabel="Windows">
            {d.wins.filter((x) => x.ws === d.ws).map((x) => (
              <View key={x.id}>
                <Pressable onPress={() => set(focusWin(d, x.id))} disabled={locked} style={st.thumb} accessibilityRole="button" accessibilityLabel={appName(x.app)} testID={`thumb-${x.app}`}>
                  <AppIcon app={x.app} size={36} /><Text style={st.gridText}>{appName(x.app)}</Text>
                </Pressable>
                <Pressable onPress={() => set({ ...closeWin(d, x.id), view: "overview" })} disabled={locked} style={st.thumbClose} accessibilityRole="button" accessibilityLabel={`Close ${appName(x.app)}`}>
                  <Text style={{ color: "#fff" }}>×</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function LockScreen({ m, onChange, locked }: { m: Machine; onChange: (m: Machine) => void; locked: boolean }) {
  const [typed, setTyped] = useState("");
  const [wrong, setWrong] = useState(false);
  const go = () => { const r = unlock(m, typed); if (r.ok) onChange(r.m); else { setWrong(true); setTyped(""); } };
  return (
    <View style={st.lock} accessibilityLabel="Lock screen" testID="lock-screen">
      <Text style={st.lockTime}>{timeOf(m.now, m.settings.clock24)}</Text>
      <Text style={{ color: "#fff", fontWeight: "700" }}>{m.users.find((u) => u.username === m.user)?.name}</Text>
      <TextInput value={typed} onChangeText={(v) => { setTyped(v); setWrong(false); }} secureTextEntry editable={!locked} placeholder="Password" placeholderTextColor="rgba(255,255,255,0.6)"
        onSubmitEditing={go} style={st.lockInput} accessibilityLabel="Password" testID="lock-password" />
      {wrong ? <Text style={[kit.err, { color: "#ff7b63" }]} accessibilityRole="alert">Sorry, that didn’t work. Please try again.</Text> : null}
      <Pressable onPress={go} disabled={locked} style={st.unlock} accessibilityRole="button" testID="lock-unlock"><Text style={{ color: "#fff", fontWeight: "700" }}>Unlock</Text></Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  screen: { height: SCREEN_HEIGHT, borderRadius: 12, borderWidth: 5, borderColor: "#1b1b1b", backgroundColor: "#000", overflow: "hidden" },
  off: { alignItems: "center", justifyContent: "center" },
  powerOn: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: "#555", backgroundColor: "#111", alignItems: "center", justifyContent: "center" },
  top: { height: 32, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6, backgroundColor: "#000" },
  topText: { color: "#fff", fontSize: 12.5, fontWeight: "700" },
  activities: { flexDirection: "row", alignItems: "center", gap: 4, height: 26, paddingHorizontal: 10, borderRadius: 13 },
  pressed: { backgroundColor: "rgba(255,255,255,0.16)" },
  pip: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.55)" },
  pipHere: { width: 26, backgroundColor: "#fff" },
  clock: { color: "#fff", fontSize: 12.5, fontWeight: "700" },
  sysbtn: { height: 26, paddingHorizontal: 10, borderRadius: 13, justifyContent: "center" },
  dot: { position: "absolute", top: 3, right: 4, width: 7, height: 7, borderRadius: 4, backgroundColor: ACCENT },
  work: { flex: 1, backgroundColor: "#4c1a57" },
  win: { ...StyleSheet.absoluteFill },
  bar: { height: 42, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, borderBottomWidth: 1 },
  title: { flex: 1, textAlign: "center", fontWeight: "700" },
  winBtn: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  menu: { position: "absolute", zIndex: 70, minWidth: 200, padding: 6, borderRadius: 12, backgroundColor: "#303030" },
  item: { minHeight: 40, paddingHorizontal: 12, justifyContent: "center", borderRadius: 8 },
  dock: { flexGrow: 0, backgroundColor: "rgba(24,24,24,0.95)" },
  dockRow: { alignItems: "center", padding: 4, gap: 2 },
  dockBtn: { width: 44, height: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  running: { position: "absolute", bottom: 1, width: 4, height: 4, borderRadius: 2, backgroundColor: ACCENT },
  sep: { width: 1, height: 28, marginHorizontal: 2, backgroundColor: "rgba(255,255,255,0.2)" },
  plain: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  overview: { ...StyleSheet.absoluteFill, zIndex: 20, backgroundColor: "rgba(15,10,18,0.9)" },
  overviewIn: { padding: 14, gap: 14, alignItems: "center" },
  search: { alignSelf: "stretch", minHeight: 40, borderRadius: 20, paddingHorizontal: 14, color: "#fff", backgroundColor: "rgba(255,255,255,0.14)", fontSize: 15 },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  gridItem: { width: 88, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: 14 },
  gridText: { color: "#fff", fontSize: 12.5, textAlign: "center" },
  spaces: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  space: { width: 84, height: 52, borderRadius: 8, borderWidth: 2, borderColor: "rgba(255,255,255,0.2)", backgroundColor: "#4c1a57", flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 3 },
  thumb: { width: 120, height: 84, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.1)", alignItems: "center", justifyContent: "center", gap: 6 },
  thumbClose: { position: "absolute", top: -6, right: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: "#3a3a3a", alignItems: "center", justifyContent: "center" },
  lock: { ...StyleSheet.absoluteFill, zIndex: 90, backgroundColor: "#2a0f26", alignItems: "center", justifyContent: "center", gap: 12, padding: 20 },
  lockTime: { color: "#fff", fontSize: 52, fontWeight: "300" },
  lockInput: { alignSelf: "stretch", minHeight: 40, borderRadius: 20, paddingHorizontal: 14, color: "#fff", backgroundColor: "rgba(255,255,255,0.16)", fontSize: 15 },
  unlock: { minHeight: 38, paddingHorizontal: 18, borderRadius: 8, backgroundColor: ACCENT, justifyContent: "center" },
});
