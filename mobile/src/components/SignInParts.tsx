// The pieces the signed-out screens share (sign-in, making an account, the
// School app's school finder): the page with a soft green wash, the
// app's mark (or the school's crest) and name, the raised card, its
// fields, labels and links, the messages, and setting up an authenticator
// app. One look for all of them, as PedsHub's app keeps it
// (components/SignInParts there). In dark the wash, the card and the fields
// take the dark palette; light keeps its own hand-picked values below.
import { useRef, type ComponentProps, type ReactNode } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { KeyboardRoom, useFieldInView } from "@/components/KeyboardRoom";
import { Button, useToast } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { groupedKey } from "@/lib/signin";
import { gutter, makeStyles, palettes, useColors, type Palette } from "@/lib/theme";

// The gap under a field plus a full-width button's height.
const BUTTON_ROOM = 80;

/** The page: the backdrop, room for the keyboard, then the top (mark, name,
 * line) and what the screen puts under them (its card). */
export function SignedOutPage({ top, children }: { top: ReactNode; children: ReactNode }) {
  const st = useSignInSt();
  const scroll = useRef<ScrollView>(null);
  // Each step's button is right under its field: keep it above the keyboard
  // as well (the iPhone simulator showed Continue hidden under the number pad).
  const inView = useFieldInView(scroll, { below: BUTTON_ROOM });
  return (
    // The wash is behind the safe area, not in it: inside, it stopped short
    // of the home bar and left a flat band across the foot of the screen
    // (seen in Expo's cloud iPhone).
    <View style={st.page}>
      <Backdrop />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardRoom>
          <ScrollView ref={scroll} {...inView} contentContainerStyle={st.wrap} keyboardShouldPersistTaps="handled">
            {top}
            {children}
          </ScrollView>
        </KeyboardRoom>
      </SafeAreaView>
    </View>
  );
}

/** The raised card the steps are in. */
export function Panel({ children, title }: { children: ReactNode; title?: string }) {
  const st = useSignInSt();
  return (
    <View style={st.panel}>
      {title ? <Text style={st.title} accessibilityRole="header">{title}</Text> : null}
      {children}
    </View>
  );
}

/** A labelled text field; the label is what a screen reader says. */
export function Field({ label, ...props }: ComponentProps<typeof TextInput> & { label?: string }) {
  const st = useSignInSt();
  const c = useColors();
  return (
    <>
      {label ? <Text style={st.label}>{label}</Text> : null}
      <TextInput placeholderTextColor={c.subtle} autoCorrect={false} accessibilityLabel={label}
        {...props} style={[st.input, props.style]} />
    </>
  );
}

/** A refusal (role alert) or a good word (role status), said as it appears. */
export function Message({ kind, text, testID }: { kind: "error" | "notice"; text: string; testID?: string }) {
  const st = useSignInSt();
  return (
    <Text style={kind === "error" ? st.error : st.notice} role={kind === "error" ? "alert" : "status"}
      accessibilityLiveRegion="polite" testID={testID}>{text}</Text>
  );
}

/** Who is signing in, with "Not you?" back to the first box. */
export function Who({ who, onChange }: { who: string; onChange: () => void }) {
  const st = useSignInSt();
  const b = useBrand();
  return (
    <View style={st.who}>
      <Text style={st.whoText} numberOfLines={1}>{who}</Text>
      <Pressable onPress={onChange} accessibilityRole="button" hitSlop={8}><Text style={[st.link, { color: b.primary }]}>Not you?</Text></Pressable>
    </View>
  );
}

export function LinkText({ label, onPress, disabled, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }) {
  const st = useSignInSt();
  const b = useBrand();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" testID={testID} style={{ alignSelf: "center", paddingVertical: 10 }}>
      <Text style={[st.link, { color: b.primary }, disabled && { opacity: 0.5 }]}>{label}</Text>
    </Pressable>
  );
}

// danitex Prep, from danitex School's signed-out screens (the owner,
// 2026-11-12): somebody practising on their own has the wrong app, so the
// line that says so takes them to the right one.
const PREP_APP = "danitex-prep://";
const PREP_APP_STORE = "https://apps.apple.com/app/id6833773891";
const PREP_PLAY_STORE = "https://play.google.com/store/apps/details?id=org.danitex.prep";

/** Opens danitex Prep. On an iPhone: the app itself when it is installed,
 * else its App Store page. Opening the app's own address and falling back
 * when iOS refuses it needs no leave in Info.plist; asking first
 * (canOpenURL) would need the scheme listed there. On Android: its Play
 * Store page, which offers Open when it is installed. */
export async function openPrep(): Promise<void> {
  if (Platform.OS === "ios") {
    try { await Linking.openURL(PREP_APP); return; } catch { /* not installed */ }
    await Linking.openURL(PREP_APP_STORE);
    return;
  }
  await Linking.openURL(PREP_PLAY_STORE);
}

/** The foot of danitex School's signed-out screens: who Prep is for, and
 * the way to it. Only the School app shows it. */
export function PrepLink() {
  const st = useSignInSt();
  return (
    <View style={st.prep}>
      <Text style={st.prepLead}>Practising for WAEC, NECO or JAMB on your own?</Text>
      <Pressable onPress={() => { openPrep().catch(() => {}); }} accessibilityRole="link" hitSlop={8} testID="download-prep"
        style={({ pressed }) => [st.prepButton, pressed && { opacity: 0.7 }]}>
        <Text style={st.prepText}>Download danitex Prep</Text>
      </Pressable>
    </View>
  );
}

/** Setting up an authenticator app when the server asks for one: the button
 * that hands the key to an app on this phone, the key to type, and the code
 * the app shows. `setup` is null while the server is asked. */
export function AuthenticatorSetup({ intro, setup, code, onCode, busy, onConfirm }: {
  intro: string; setup: { uri: string; secret: string } | null; code: string; onCode: (c: string) => void; busy: boolean; onConfirm: () => void;
}) {
  const st = useSignInSt();
  const toast = useToast();
  return (
    <>
      <Text style={st.lead}>{intro}</Text>
      {setup ? (
        <>
          <Button label="Add to an authenticator app" icon="external" style={st.full}
            onPress={() => Linking.openURL(setup.uri).catch(() => toast("No authenticator app opened it: type the key instead", { error: true }))} />
          <Text style={[st.label, { marginTop: 14 }]}>Or type this key into the app</Text>
          <Text selectable style={st.key} testID="totp-key">{groupedKey(setup.secret)}</Text>
          <Field label="The 6-digit code the app shows" value={code} onChangeText={onCode} keyboardType="number-pad" maxLength={8}
            onSubmitEditing={onConfirm} style={st.code} testID="totp-code" />
          <Button kind="primary" label="Confirm" busy={busy} disabled={code.trim().length < 6} onPress={onConfirm} style={st.full} />
        </>
      ) : <Text style={st.lead}>One moment…</Text>}
    </>
  );
}

/** The soft background: a pale wash of the brand fading to white (to the
 * dark page in dark), with two faint circles of green and gold, so the
 * screen is not flat. */
export function Backdrop() {
  const b = useBrand();
  const c = useColors();
  return (
    // width and height 100% as well as absoluteFill: a browser sizes an
    // <svg> by its viewBox's shape when no height is given (390 wide made
    // it 780 tall), which left a band at the foot of a taller screen with
    // the gold circle cut off straight across it.
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 800">
      <Defs>
        <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={b.line} stopOpacity="0.55" />
          <Stop offset="0.55" stopColor={b.soft} />
          <Stop offset="1" stopColor={c === palettes.light ? "#ffffff" : c.bg} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="400" height="800" fill="url(#wash)" />
      <Circle cx="360" cy="70" r="150" fill={b.primary} opacity="0.07" />
      <Circle cx="20" cy="720" r="190" fill={c.gold} opacity="0.08" />
    </Svg>
  );
}

/** The signed-out pages' styles, for the scheme on screen (the sign-in and
 * school finder screens use them too: `const page = useSignInSt()`). */
export const useSignInSt = makeStyles((c) => {
  const own = ownLook(c);
  return {
    page: { flex: 1, backgroundColor: own.page },
    wrap: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: gutter + 8, paddingVertical: 30 },
    h1: { color: c.text, fontSize: 32, fontWeight: "800", letterSpacing: -0.6, marginTop: 16, textAlign: "center" },
    tagline: { color: c.muted, fontSize: 15.5, lineHeight: 21, marginTop: 6, textAlign: "center", maxWidth: 300 },
    panel: { width: "100%", maxWidth: 480, marginTop: 26, backgroundColor: c.card, borderRadius: 20, padding: 20,
      borderWidth: 1, borderColor: own.panelEdge, ...own.lift },
    title: { color: c.text, fontSize: 21, fontWeight: "800", letterSpacing: -0.3, textAlign: "center", marginBottom: 14 },
    label: { color: c.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6, marginTop: 4 },
    input: { borderWidth: 1, borderColor: c.borderStrong, borderRadius: 12, paddingHorizontal: 14, height: 52, fontSize: 16, color: c.text, backgroundColor: own.field, marginBottom: 12 },
    code: { letterSpacing: 4, textAlign: "center", fontSize: 18 },
    full: { alignSelf: "stretch", marginTop: 2 },
    link: { fontSize: 15, fontWeight: "600" },
    lead: { color: c.muted, fontSize: 15, lineHeight: 21, marginBottom: 12, textAlign: "center" },
    error: { color: c.dangerFg, backgroundColor: c.dangerBg, borderColor: c.dangerBd, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 14.5, overflow: "hidden" },
    notice: { color: c.okFg, backgroundColor: c.okBg, borderColor: c.okBd, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 14.5, overflow: "hidden" },
    who: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, padding: 10, borderRadius: 10, backgroundColor: c.bg, marginBottom: 12 },
    whoText: { flex: 1, color: c.text, fontSize: 15 },
    prep: { alignItems: "center", marginTop: 22, gap: 2 },
    prepLead: { color: c.subtle, fontSize: 13.5, textAlign: "center" },
    // danitex's own green, not the school's colour: it is danitex's app.
    prepButton: { paddingVertical: 8, paddingHorizontal: 12, minHeight: 40, justifyContent: "center" },
    prepText: { color: c.primary, fontSize: 15, fontWeight: "700" },
    key: { fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontSize: 17, color: c.text, textAlign: "center", padding: 10, backgroundColor: c.bg, borderRadius: 10, marginBottom: 12, letterSpacing: 1 },
  };
});

/** The signed-out pages' own light values (a greener page, a softer field,
 * a deeper lift than the app's cards), kept exactly as they were; in dark
 * the palette's page, field and card edge, and the dark card's plain lift. */
function ownLook(c: Palette) {
  if (c !== palettes.light) return { page: c.bg, field: c.input, panelEdge: c.border, lift: c.shadow };
  return {
    page: "#f7fbf9",
    field: "#fafcfb",
    panelEdge: "#e3ebe6",
    lift: { shadowColor: "#123e2e", shadowOpacity: 0.1, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 4 },
  };
}
