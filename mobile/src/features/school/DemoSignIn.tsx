// The demo school's sign-in screen in danitex School: who to look around
// as (lib/demo.ts). The demo has no sign-in of its own, as on the website:
// its people are made up, so there is nothing to sign in to.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Message, Panel, useSignInSt } from "@/components/SignInParts";
import { useBrand } from "@/lib/brand";
import { demoSignIn, personaIcon, type Demo, type DemoPersona } from "@/lib/demo";
import { useSession } from "@/lib/session";
import { makeStyles, useColors } from "@/lib/theme";

export function DemoSignIn({ demo }: { demo: Demo }) {
  const { origin, setSignedIn } = useSession();
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const page = useSignInSt();
  const [chosen, setChosen] = useState<DemoPersona["persona"] | null>(null);
  const [error, setError] = useState("");
  const personas = demo.personas ?? [];
  const go = async (p: DemoPersona["persona"]) => {
    setChosen(p); setError("");
    try {
      await setSignedIn(await demoSignIn(origin, p));
    } catch (e) {
      setError((e as Error).message || "The demo could not be opened. Try again.");
      setChosen(null);
    }
  };
  if (personas.length === 0) {
    return (
      <Panel title="Try the demo">
        <Text style={page.lead}>The demo school is being set up again. Please try in a few minutes.</Text>
      </Panel>
    );
  }
  return (
    <Panel title="Try the demo">
      <Text style={page.lead}>No account needed. Look around as:</Text>
      {error ? <Message kind="error" text={error} testID="demo-error" /> : null}
      <View accessibilityLabel="Look around as">
        {personas.map((p, i) => (
          <Pressable key={p.persona} onPress={() => go(p.persona)} disabled={chosen !== null} testID={`demo-${p.persona}`}
            accessibilityRole="button" accessibilityLabel={`${p.label}: ${p.name}. ${p.detail}`} accessibilityState={{ busy: chosen === p.persona, disabled: chosen !== null }}
            style={({ pressed }) => [st.item, i > 0 && st.rule, pressed && { backgroundColor: colors.well }, chosen !== null && chosen !== p.persona && { opacity: 0.5 }]}>
            <View style={[st.icon, { backgroundColor: b.soft }]}><Icon name={personaIcon[p.persona]} size={22} color={b.primary} /></View>
            <View style={{ flex: 1 }}>
              <Text style={st.label}>{p.label}</Text>
              <Text style={st.who} numberOfLines={2}>{`${p.name} · ${p.detail}`}</Text>
            </View>
            <Icon name="right" size={18} color={colors.subtle} />
          </Pressable>
        ))}
      </View>
      <Text style={st.foot}>{`Everyone here is made up. A visit lasts ${demo.session_minutes} minutes, and every change is reset each night.`}</Text>
    </Panel>
  );
}

/** The slim strip over every screen of a demo session, as on the website:
 * where the visitor is, that nothing they do lasts, and the way out. */
export function DemoBanner({ topInset }: { topInset: number }) {
  const { signOut } = useSession();
  const colors = useColors();
  const st = useSt();
  return (
    <View style={[st.banner, { paddingTop: topInset + 6 }]} accessibilityLabel="Demo" testID="demo-banner">
      <Icon name="flask" size={16} color={colors.warnFg} />
      {/* Capped: at the largest text sizes the strip took a third of the
          screen, over every screen of the demo. */}
      <Text style={st.bannerText} maxFontSizeMultiplier={BANNER_SCALE}>You’re exploring the demo school. Changes are reset every night.</Text>
      <Pressable onPress={() => signOut()} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [st.exit, pressed && { opacity: 0.7 }]} testID="demo-exit">
        <Icon name="exit" size={14} color={colors.text} />
        <Text style={st.exitText} maxFontSizeMultiplier={BANNER_SCALE}>Exit demo</Text>
      </Pressable>
    </View>
  );
}

const BANNER_SCALE = 1.3;

const useSt = makeStyles((colors) => ({
  item: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 6, borderRadius: 12, minHeight: 64 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  icon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  label: { color: colors.text, fontSize: 16, fontWeight: "700" },
  who: { color: colors.muted, fontSize: 13.5, marginTop: 2, lineHeight: 18 },
  foot: { color: colors.subtle, fontSize: 13, lineHeight: 18, textAlign: "center", marginTop: 12 },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 6, backgroundColor: colors.warnBg, borderBottomWidth: 1, borderBottomColor: colors.warnBd },
  bannerText: { flex: 1, color: colors.text, fontSize: 12.5, lineHeight: 16 },
  exit: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 30, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: colors.warnBd, backgroundColor: colors.card },
  exitText: { color: colors.text, fontSize: 13, fontWeight: "700" },
}));
