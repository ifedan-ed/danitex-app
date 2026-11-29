// danitex School's first screen: which school? The person types part of the
// school's name and picks it from danitex's school finder (the same list as
// the website's, GET /api/v1/directory/schools: only schools that chose to
// be listed). A school that is not listed is reached by typing its address
// (kings.danitex.org), which the school gives its families. The choice is
// kept on the phone; sign-in then happens at that school's own address.
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { LinkText, Message, Panel, PrepLink, SignedOutPage, useSignInSt } from "@/components/SignInParts";
import { Button } from "@/components/ui";
import { brandFrom } from "@/lib/brand";
import { originOf } from "@/lib/config";
import { findSchools, schoolHostFrom, type School } from "@/lib/school";
import { useSession } from "@/lib/session";
import { makeStyles, palettes, useColors, useScheme } from "@/lib/theme";

/** Wait this long after the last key before asking, so typing a name is
 * one search, not one per letter (the finder allows 120 a minute). */
const DEBOUNCE_MS = 300;

export default function FindSchool() {
  const { chooseSchool } = useSession();
  const colors = useColors();
  const scheme = useScheme();
  const page = useSignInSt();
  const st = useSt();
  const [q, setQ] = useState("");
  const [list, setList] = useState<School[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [byAddress, setByAddress] = useState(false);
  const [address, setAddress] = useState("");
  const asked = useRef<AbortController | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      asked.current?.abort();
      const ac = new AbortController();
      asked.current = ac;
      setBusy(true);
      findSchools(q, ac.signal)
        .then((s) => { setList(s); setError(""); })
        .catch((e) => { if ((e as Error)?.name !== "AbortError") setError((e as Error).message); })
        .finally(() => { if (asked.current === ac) setBusy(false); });
    }, q ? DEBOUNCE_MS : 0);
    return () => clearTimeout(t);
  }, [q]);

  // An unlisted school by its address: its name and colour from its own
  // public page (GET /api/v1/school), which also proves the address is a
  // school on danitex before the phone keeps it.
  const openAddress = async () => {
    const host = schoolHostFrom(address);
    if (!host) { setError("That isn't a school's danitex address. It looks like kings.danitex.org."); return; }
    setBusy(true); setError("");
    try {
      const res = await fetch(`${originOf(host)}/api/v1/school`, { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error(res.status === 404 ? "There's no school at that address." : "The school could not be reached. Try again.");
      const d = (await res.json()) as { name: string; slug: string; branding?: { display_name?: string; motto?: string; primary_colour?: string } };
      await chooseSchool({ name: d.branding?.display_name || d.name, slug: d.slug, address: host, motto: d.branding?.motto || "", primary_colour: d.branding?.primary_colour || "" });
    } catch (e) {
      setError((e as Error).message === "Network request failed" ? "danitex could not be reached. Check your connection." : (e as Error).message);
    }
    setBusy(false);
  };

  // danitex's mark: deep green on the light page; in dark the deep green
  // would vanish into the page, so the mark takes danitex's own green (its
  // white "d" reads on it, as on the light page).
  return (
    <SignedOutPage top={<><Logo size={84} colour={scheme === "dark" ? palettes.light.primary : colors.primaryDeep} /><Text style={page.h1}>danitex School</Text>
      <Text style={page.tagline}>Results, scores, fees and notices from your school.</Text></>}>
      <Panel title="Find your school">
        {error ? <Message kind="error" text={error} /> : null}
        {!byAddress ? (
          <>
            <View style={st.search}>
              <Icon name="search" size={20} color={colors.subtle} />
              <TextInput value={q} onChangeText={setQ} placeholder="Your school's name" placeholderTextColor={colors.subtle}
                autoCorrect={false} returnKeyType="search" style={st.searchInput} accessibilityLabel="Your school's name" testID="school-search" />
              {busy ? <ActivityIndicator color={colors.primary} /> : null}
            </View>
            {list && list.length === 0 && !busy ? (
              <Text style={[page.lead, { marginTop: 12 }]}>{q ? `No listed school matches “${q.trim()}”.` : "No schools are listed yet."}</Text>
            ) : null}
            <View style={{ marginTop: 6 }}>
              {(list ?? []).map((s) => {
                // Each school's own colour, made readable for the scheme.
                const sb = brandFrom(s.primary_colour, scheme);
                return (
                  <Pressable key={s.slug} onPress={() => chooseSchool(s)} style={({ pressed }) => [st.item, pressed && { backgroundColor: colors.well }]}
                    accessibilityRole="button" accessibilityLabel={`${s.name}, ${s.address}`} testID={`school-${s.slug}`}>
                    <View style={[st.dot, { backgroundColor: sb.primary }]}>
                      <Text style={[st.dotText, { color: sb.onPrimary }]}>{s.name.trim().charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={st.name} numberOfLines={2}>{s.name}</Text>
                      <Text style={st.addr} numberOfLines={1}>{s.motto || s.address}</Text>
                    </View>
                    <Icon name="right" size={18} color={colors.subtle} />
                  </Pressable>
                );
              })}
            </View>
            <LinkText label="My school isn't listed" onPress={() => { setByAddress(true); setError(""); }} testID="school-by-address" />
          </>
        ) : (
          <>
            <Text style={page.lead}>Type your school’s danitex address. Your school office can tell you what it is.</Text>
            <TextInput value={address} onChangeText={setAddress} placeholder="kings.danitex.org" placeholderTextColor={colors.subtle}
              autoCapitalize="none" autoCorrect={false} keyboardType="url" style={page.input} accessibilityLabel="School address" onSubmitEditing={openAddress} />
            <Button kind="primary" label="Continue" busy={busy} disabled={!address.trim()} onPress={openAddress} style={page.full} />
            <LinkText label="Search by name instead" onPress={() => { setByAddress(false); setError(""); }} />
          </>
        )}
      </Panel>
      <PrepLink />
    </SignedOutPage>
  );
}

const useSt = makeStyles((colors) => ({
  search: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 12, paddingHorizontal: 12, height: 52,
    // The same ground as the signed-out pages' fields (SignInParts): its
    // near-white in light, the field ground in dark.
    backgroundColor: colors === palettes.light ? "#fafcfb" : colors.input },
  searchInput: { flex: 1, fontSize: 16, color: colors.text, height: 50 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 12 },
  dot: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  // Its colour is the school's onPrimary, set where it is drawn.
  dotText: { fontSize: 18, fontWeight: "800" },
  name: { color: colors.text, fontSize: 16, fontWeight: "700" },
  addr: { color: colors.muted, fontSize: 13.5, marginTop: 2 },
}));
