// Settings on the phone (web/src/complabs/linux/SettingsApp.tsx), cut to
// the panels the lab uses: Appearance; Privacy & Security, Screen Lock;
// System, Date & Time and Users. The panels are a row across the top
// rather than a sidebar, for the width. Changing accounts needs an
// administrator's password first (`auth`, the screen's "Authentication
// Required" box), as GNOME's Unlock… does.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { tap } from "@/components/ui";
import { addAccount, removeAccount, setAdmin, setSettings, type NewUser } from "./actions";
import { ACCENT, Box, Btn, Field, kit, Options, Row, Toggle, type Look } from "./kit";
import { suggestUsername, type Machine, type Settings } from "./machine";

type Page = "appearance" | "privacy" | "lock" | "system" | "time" | "users" | { user: string };
const top: [Page, string][] = [["appearance", "Appearance"], ["privacy", "Privacy & Security"], ["system", "System"]];
const names = { appearance: "Appearance", privacy: "Privacy & Security", lock: "Screen Lock", system: "System", time: "Date & Time", users: "Users" };
const parentOf = (p: Page): Page | null => (p === "lock" ? "privacy" : p === "time" || p === "users" ? "system" : typeof p === "object" ? "users" : null);
const topOf = (p: Page): Page => { let x = p; while (parentOf(x)) x = parentOf(x) as Page; return x; };

export function SettingsApp({ m, onChange, locked, auth, look }: { m: Machine; onChange: (m: Machine) => void; locked: boolean; auth: (then: (m: Machine) => Machine) => void; look: Look }) {
  const [page, setPage] = useState<Page>("appearance");
  // Unlocked by a password, for this window: GNOME's "Unlock…".
  const [unlocked, setUnlocked] = useState(false);
  const s = m.settings;
  const set = (patch: Partial<Settings>) => { if (!locked) onChange(setSettings(m, patch)); };
  const back = parentOf(page);
  const unlock = () => auth((x) => { setUnlocked(true); return x; });
  const title = typeof page === "object" ? m.users.find((u) => u.username === page.user)?.name ?? page.user : names[page];
  const link = (p: Page, label: string) => (
    <Pressable onPress={() => { if (!locked) { tap(); setPage(p); } }} accessibilityRole="button" testID={`settings-${label}`}>
      <Row label={label} look={look}><Text style={{ color: look.dim }}>›</Text></Row>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: look.bg }} accessibilityLabel="Settings">
      <View style={[st.side, { backgroundColor: look.side, borderColor: look.border }]}>
        {top.map(([p, label]) => (
          <Pressable key={label} onPress={() => { if (!locked) { tap(); setPage(p); } }} style={[st.tab, topOf(page) === p && { backgroundColor: look.sel, borderColor: ACCENT }]} accessibilityRole="button"
            accessibilityState={{ selected: topOf(page) === p }} testID={`settings-top-${p}`}>
            <Text style={{ color: look.fg, fontSize: 13, fontWeight: topOf(page) === p ? "700" : "400" }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={st.page} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {back ? <Btn small kind="flat" look={look} label={`‹ ${typeof back === "object" ? "" : names[back]}`} accessibilityLabel="Back" onPress={() => setPage(back)} testID="settings-back" /> : null}
        <Text style={[st.h, { color: look.fg }]}>{title}</Text>
        {page === "appearance" ? (
          <>
            <Options label="Style" look={look} value={s.style} onChange={(v) => set({ style: v })} options={[["light", "Light"], ["dark", "Dark"]]} disabled={locked} testID="style" />
            <Row label="Auto-hide the Dock" look={look}><Toggle on={s.dockAutohide} label="Auto-hide the Dock" disabled={locked} onChange={(v) => set({ dockAutohide: v })} testID="dock-hide" /></Row>
            <Options label="Position on Screen" look={look} value={s.dockPosition} onChange={(v) => set({ dockPosition: v })} options={[["left", "Left"], ["bottom", "Bottom"], ["right", "Right"]]} disabled={locked} testID="dock-pos" />
          </>
        ) : null}
        {page === "privacy" ? link("lock", "Screen Lock") : null}
        {page === "lock" ? (
          <>
            <Options label="Blank Screen Delay" look={look} value={s.blankMinutes} onChange={(v) => set({ blankMinutes: v })} disabled={locked} testID="blank"
              options={[...[1, 2, 3, 4, 5, 8, 10, 12, 15].map((n) => [n, `${n} minute${n === 1 ? "" : "s"}`] as const), [0, "Never"] as const]} />
            <Row label="Automatic Screen Lock" look={look}><Toggle on={s.autoLock} label="Automatic Screen Lock" disabled={locked} onChange={(v) => set({ autoLock: v })} testID="autolock" /></Row>
            <Options label="Automatic Screen Lock Delay" look={look} value={s.lockDelayMinutes} onChange={(v) => set({ lockDelayMinutes: v })} disabled={locked || !s.autoLock} testID="lockdelay"
              options={[[0, "Screen Turns Off"], [0.5, "30 seconds"], [1, "1 minute"], [2, "2 minutes"], [3, "3 minutes"], [5, "5 minutes"], [30, "30 minutes"], [60, "1 hour"]]} />
          </>
        ) : null}
        {page === "system" ? <View style={{ gap: 1 }}>{link("time", "Date & Time")}{link("users", "Users")}</View> : null}
        {page === "time" ? (
          <>
            <Row label="Automatic Date & Time" look={look}><Toggle on={s.autoTime} label="Automatic Date & Time" disabled={locked} onChange={(v) => set({ autoTime: v })} /></Row>
            <Options label="Time Format" look={look} value={s.clock24 ? "24" : "12"} onChange={(v) => set({ clock24: v === "24" })} options={[["24", "24-hour"], ["12", "AM / PM"]]} disabled={locked} testID="clock" />
          </>
        ) : null}
        {page === "users" ? <Users m={m} onChange={onChange} locked={locked} unlocked={unlocked} onUnlock={unlock} onOpen={(u) => setPage({ user: u })} look={look} /> : null}
        {typeof page === "object" ? <UserPage m={m} username={page.user} onChange={onChange} locked={locked} unlocked={unlocked} onUnlock={unlock} onGone={() => setPage("users")} look={look} /> : null}
      </ScrollView>
    </View>
  );
}

function Unlock({ unlocked, onUnlock, locked, look }: { unlocked: boolean; onUnlock: () => void; locked: boolean; look: Look }) {
  if (unlocked) return null;
  return (
    <View style={[st.banner, { backgroundColor: look.sel }]}>
      <Text style={{ color: look.fg, flex: 1, fontSize: 13 }}>Some settings must be unlocked before they can be changed.</Text>
      <Btn small look={look} label="Unlock…" disabled={locked} onPress={onUnlock} testID="users-unlock" />
    </View>
  );
}

function Users({ m, onChange, locked, unlocked, onUnlock, onOpen, look }: { m: Machine; onChange: (m: Machine) => void; locked: boolean; unlocked: boolean; onUnlock: () => void; onOpen: (u: string) => void; look: Look }) {
  const blank: NewUser = { name: "", username: "", admin: false, password: "", again: "" };
  const [adding, setAdding] = useState<NewUser | null>(null);
  const [err, setErr] = useState("");
  return (
    <>
      <Unlock unlocked={unlocked} onUnlock={onUnlock} locked={locked} look={look} />
      <View style={{ gap: 1 }}>
        {m.users.map((u) => (
          <Pressable key={u.username} onPress={() => { if (!locked) onOpen(u.username); }} accessibilityRole="button" testID={`user-${u.username}`}>
            <Row label={`${u.name}${u.username === m.user ? " (you)" : ""}`} look={look}><Text style={{ color: look.dim }}>{`${u.admin ? "Administrator" : "Standard"} ›`}</Text></Row>
          </Pressable>
        ))}
      </View>
      <Btn look={look} label="Add User…" disabled={locked || !unlocked} onPress={() => { setAdding(blank); setErr(""); }} testID="users-add" />
      {adding ? (
        <Box title="Add User" look={look} testID="add-user">
          <Options label="Account Type" look={look} value={adding.admin ? "admin" : "standard"} onChange={(v) => setAdding({ ...adding, admin: v === "admin" })} options={[["standard", "Standard"], ["admin", "Administrator"]]} testID="add-type" />
          <Field label="Name" look={look} value={adding.name} autoCapitalize="words" testID="add-name"
            onChangeText={(v) => setAdding({ ...adding, name: v, username: adding.username === suggestUsername(adding.name) ? suggestUsername(v) : adding.username })} />
          <Field label="Username" look={look} value={adding.username} onChangeText={(v) => setAdding({ ...adding, username: v })} testID="add-username" />
          <Field label="Password" look={look} value={adding.password} secureTextEntry onChangeText={(v) => setAdding({ ...adding, password: v })} testID="add-password" />
          <Field label="Confirm" look={look} value={adding.again} secureTextEntry onChangeText={(v) => setAdding({ ...adding, again: v })} testID="add-again" />
          {err ? <Text style={kit.err} accessibilityRole="alert">{err}</Text> : null}
          <View style={kit.buttons}>
            <Btn look={look} label="Cancel" onPress={() => setAdding(null)} />
            <Btn look={look} kind="suggested" label="Add" testID="add-ok" onPress={() => { const r = addAccount(m, adding); if (!r.ok) { setErr(r.why); return; } onChange(r.m); setAdding(null); }} />
          </View>
        </Box>
      ) : null}
    </>
  );
}

function UserPage({ m, username, onChange, locked, unlocked, onUnlock, onGone, look }: { m: Machine; username: string; onChange: (m: Machine) => void; locked: boolean; unlocked: boolean; onUnlock: () => void; onGone: () => void; look: Look }) {
  const u = m.users.find((x) => x.username === username);
  const [err, setErr] = useState("");
  if (!u) return null;
  return (
    <>
      <Unlock unlocked={unlocked} onUnlock={onUnlock} locked={locked} look={look} />
      <Row label="Username" look={look}><Text style={[kit.mono, { color: look.dim }]}>{u.username}</Text></Row>
      <Row label="Administrator" look={look}>
        <Toggle on={u.admin} label="Administrator" disabled={locked || !unlocked} testID="user-admin" onChange={(v) => { const r = setAdmin(m, u.username, v); if (r.ok) { onChange(r.m); setErr(""); } else setErr(r.why); }} />
      </Row>
      {u.username !== m.user ? <Btn look={look} kind="destructive" label="Remove User…" disabled={locked || !unlocked} onPress={() => { const r = removeAccount(m, u.username); if (r.ok) { onChange(r.m); onGone(); } else setErr(r.why); }} /> : null}
      {err ? <Text style={kit.err} accessibilityRole="alert">{err}</Text> : null}
    </>
  );
}

const st = StyleSheet.create({
  side: { flexDirection: "row", flexWrap: "wrap", gap: 4, padding: 4, borderBottomWidth: 1 },
  tab: { minHeight: 34, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "transparent", justifyContent: "center" },
  page: { padding: 10, gap: 10 },
  h: { fontSize: 18, fontWeight: "800" },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10 },
});
