// Software on the phone (web/src/complabs/linux/SoftwareApp.tsx): Explore
// and search, an app's page with its source (Ubuntu's repositories or
// Flathub), Install and Remove; Installed; and Updates. Installing from
// Ubuntu's repositories asks for an administrator's password; Flathub apps
// do not, as on a computer where Flatpak's rules let administrators
// install them.
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { tap } from "@/components/ui";
import { installedHere, restartNow, storeInstall, storeRemove, updateAll } from "./actions";
import { AppIcon } from "./Icons";
import { Btn, kit, Options, type Look } from "./kit";
import { openApp, type Machine } from "./machine";
import { installedApps, kbSize, offers, restartNeeded, search, upgrades, type Offer } from "./packages";

type Tab = "explore" | "installed" | "updates";

// One card per app: the same app from two sources is one card.
const unique = (list: readonly Offer[]) => list.filter((o, i) => list.findIndex((x) => x.app === o.app) === i);

export function SoftwareApp({ m, onChange, locked, auth, look }: { m: Machine; onChange: (m: Machine) => void; locked: boolean; auth: (then: (m: Machine) => Machine) => void; look: Look }) {
  const [tab, setTab] = useState<Tab>("explore");
  const [words, setWords] = useState("");
  const [app, setApp] = useState<string | null>(null);
  const [source, setSource] = useState<Offer["source"] | null>(null);
  // Software checks for updates when asked (or on its own, every day).
  const [checked, setChecked] = useState(false);

  if (app) {
    const sources = offers.filter((o) => o.app === app);
    const o = sources.find((x) => x.source === source) ?? sources.find((x) => installedHere(m, x)) ?? (sources[0] as Offer);
    const there = installedHere(m, o);
    return (
      <ScrollView style={{ flex: 1, backgroundColor: look.bg }} contentContainerStyle={st.page} nestedScrollEnabled accessibilityLabel="Software">
        <Btn small kind="flat" look={look} label="‹ Back" accessibilityLabel="Back" disabled={locked} onPress={() => { setApp(null); setSource(null); }} testID="soft-back" />
        <View style={st.head}>
          <AppIcon app={`app:${o.app}`} size={56} />
          <View style={{ flex: 1 }}>
            <Text style={[st.h, { color: look.fg }]}>{o.app}</Text>
            <Text style={{ color: look.dim }}>{o.summary}</Text>
          </View>
        </View>
        <Options label="Source" look={look} value={o.source} disabled={locked || sources.length < 2} onChange={setSource} testID="soft-source"
          options={sources.map((x) => [x.source, x.source === "deb" ? "Ubuntu (deb)" : "Flathub (Flatpak)"] as const)} />
        <View style={st.facts}>
          <Fact name="Version" value={o.version} look={look} />
          <Fact name="Download Size" value={kbSize(o.kb)} look={look} />
          <Fact name="Developer" value={o.source === "flatpak" ? (o.verified ? "Verified" : "Unverified") : o.section === "main" ? "Ubuntu (main)" : "Ubuntu community (universe)"} look={look} />
          <Fact name="ID" value={o.id} look={look} mono />
        </View>
        <View style={kit.buttons}>
          {there ? (
            <>
              <Btn look={look} kind="suggested" label="Open" disabled={locked} testID="soft-open" onPress={() => onChange({ ...m, desk: openApp(m.desk, `app:${o.app}`) })} />
              <Btn look={look} kind="destructive" label="Uninstall" disabled={locked} testID="soft-uninstall" onPress={() => (o.source === "deb" ? auth((x) => storeRemove(x, o)) : onChange(storeRemove(m, o)))} />
            </>
          ) : (
            <Btn look={look} kind="suggested" label="Install" disabled={locked} testID="soft-install" onPress={() => (o.source === "deb" ? auth((x) => storeInstall(x, o)) : onChange(storeInstall(m, o)))} />
          )}
        </View>
      </ScrollView>
    );
  }

  const fresh = checked || m.pkgs.listsFresh;
  const ups = fresh ? upgrades(m.pkgs) : [];
  const list = tab === "installed" ? installedApps(m.pkgs) : words.trim() ? unique(search(words)) : unique(offers.filter((o) => o.app && !/Writer/.test(o.app)));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: look.bg }} contentContainerStyle={st.page} nestedScrollEnabled keyboardShouldPersistTaps="handled" accessibilityLabel="Software">
      <Options label="Software" look={look} value={tab} onChange={setTab} disabled={locked} testID="soft-tab"
        options={[["explore", "Explore"], ["installed", "Installed"], ["updates", `Updates${ups.length ? ` (${ups.length})` : ""}`]]} />
      {tab === "explore" ? (
        <TextInput value={words} onChangeText={setWords} editable={!locked} placeholder="Search" placeholderTextColor={look.dim} autoCapitalize="none" autoCorrect={false}
          style={[st.search, { borderColor: look.border, backgroundColor: look.field, color: look.fg }]} accessibilityLabel="Search apps" testID="soft-search" />
      ) : null}
      {tab !== "updates" ? (
        list.length === 0 ? <Text style={{ color: look.dim }}>{tab === "installed" ? "No apps installed" : words.trim() ? "No App Found" : ""}</Text> : (
          <View style={{ gap: 8 }} accessibilityLabel="Apps">
            {list.map((o) => {
              const there = offers.some((x) => x.app === o.app && installedHere(m, x));
              return (
                <Pressable key={`${o.app}-${o.source}`} disabled={locked} onPress={() => { tap(); setApp(o.app as string); }} accessibilityRole="button" accessibilityLabel={o.app}
                  testID={`soft-app-${o.app}`} style={[st.card, { borderColor: look.border, backgroundColor: look.card }]}>
                  <AppIcon app={`app:${o.app}`} size={40} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: look.fg, fontWeight: "700" }}>{o.app}</Text>
                    <Text style={{ color: look.dim, fontSize: 13 }} numberOfLines={2}>{o.summary}</Text>
                  </View>
                  {there ? <Text style={[st.badge, { backgroundColor: look.sel, color: look.fg }]}>Installed</Text> : null}
                </Pressable>
              );
            })}
          </View>
        )
      ) : !fresh ? (
        <Btn look={look} kind="suggested" label="Check for Updates" disabled={locked} onPress={() => setChecked(true)} testID="soft-check" />
      ) : ups.length === 0 ? (
        restartNeeded(m.pkgs) ? (
          <View style={[st.banner, { backgroundColor: look.sel }]}>
            <Text style={{ color: look.fg, flex: 1 }}>Restart Required</Text>
            <Btn small look={look} label="Restart" disabled={locked} onPress={() => onChange(restartNow(m))} testID="soft-restart" />
          </View>
        ) : <Text style={{ color: look.dim }}>Up to Date</Text>
      ) : (
        <>
          <View style={{ gap: 1 }} accessibilityLabel="Updates">
            {ups.map((u) => (
              <View key={u.id} style={[st.up, { backgroundColor: look.card }]}>
                <Text style={[kit.mono, { color: look.fg }]}>{u.id}</Text>
                <Text style={{ color: look.dim, fontSize: 12.5 }}>{`${u.from} → ${u.to}${u.security ? " · security" : ""}`}</Text>
              </View>
            ))}
          </View>
          <Btn look={look} kind="suggested" label="Update All" disabled={locked} onPress={() => auth((x) => updateAll(x))} testID="soft-update-all" />
        </>
      )}
    </ScrollView>
  );
}

function Fact({ name, value, look, mono }: { name: string; value: string; look: Look; mono?: boolean }) {
  return (
    <View style={[st.fact, { borderColor: look.border, backgroundColor: look.card }]}>
      <Text style={{ color: look.dim, fontSize: 12 }}>{name}</Text>
      <Text style={[{ color: look.fg, fontWeight: "700" }, mono && kit.mono]}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  page: { padding: 10, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  h: { fontSize: 18, fontWeight: "800" },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  fact: { flexGrow: 1, minWidth: 130, padding: 8, borderRadius: 10, borderWidth: 1 },
  search: { minHeight: 40, borderWidth: 1, borderRadius: 20, paddingHorizontal: 14, fontSize: 15 },
  card: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 12, borderWidth: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 1, borderRadius: 10, fontSize: 12, fontWeight: "700", overflow: "hidden" },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10 },
  up: { padding: 10, gap: 2 },
});
