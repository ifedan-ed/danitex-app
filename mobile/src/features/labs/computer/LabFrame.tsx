// The frame of every computer lab on the phone (web/src/complabs/LabFrame.tsx):
// its name, what it is, whether it has been mastered, and its ways of
// working as tabs; with the pieces every lab uses: a panel, a callout, the
// mastery check's introduction and its verdict. The tabs scroll sideways
// because four tab names ("The boot sequence", "Mastery check") do not fit
// a phone's width side by side.
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { Screen } from "@/components/Screen";
import { Badge, Button, tap } from "@/components/ui";
import { computerProgress } from "@/features/labs/stores";
import { gutter, makeStyles, radius, useColors, type Palette } from "@/lib/theme";
import { onPhone, type LabInfo } from "./catalogue";

export function LabFrame<T extends string>({ lab, tabs, tab, onTab, children }: {
  lab: LabInfo; tabs: readonly { value: T; label: string }[]; tab: T; onTab: (t: T) => void; children: ReactNode;
}) {
  const { progress } = computerProgress.use();
  const mastered = progress[lab.id]?.mastered;
  const st = useSt();
  return (
    <Screen title={lab.name} testID={`complab-${lab.id}-screen`}>
      <View style={st.head}>
        <Text style={st.summary}>{lab.summary}</Text>
        {mastered ? <Badge tone="ok" label="Mastered" /> : null}
        {/* A lab made for a keyboard and a mouse says once, at its top, what a phone changes. */}
        {onPhone[lab.id] ? <Text style={st.phone} testID="on-phone">{`On a phone: ${onPhone[lab.id]}`}</Text> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.tabs} accessibilityRole="tablist">
        {tabs.map((t) => (
          <Pressable key={t.value} onPress={() => { if (t.value !== tab) { tap(); onTab(t.value); } }} style={[st.tab, t.value === tab && st.tabOn]}
            accessibilityRole="tab" accessibilityState={{ selected: t.value === tab }} testID={`tab-${t.value}`}>
            <Text style={[st.tabText, t.value === tab && st.tabTextOn]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={st.body}>{children}</View>
    </Screen>
  );
}

/** A white card with an optional heading: one part of a lab's screen. */
export function Panel({ title, label, children, style }: { title?: string; label?: string; children: ReactNode; style?: object }) {
  const st = useSt();
  return (
    <View style={[st.panel, style]} accessibilityLabel={label}>
      {label ? <Text style={st.micro}>{label}</Text> : null}
      {title ? <Text style={st.h} accessibilityRole="header">{title}</Text> : null}
      {children}
    </View>
  );
}

type Tone = "info" | "success" | "danger" | "warning";
function toneOf(c: Palette, tone: Tone): [string, string, string, IconName] {
  switch (tone) {
    case "info": return [c.infoBg, c.infoBd, c.infoFg, "info"];
    case "success": return [c.okBg, c.okBd, c.okFg, "check"];
    case "danger": return [c.dangerBg, c.dangerBd, c.dangerFg, "x"];
    case "warning": return [c.warnBg, c.warnBd, c.warnFg, "info"];
  }
}

/** A titled note on a soft ground (the website's Callout). */
export function Callout({ tone = "info", title, children }: { tone?: Tone; title: string; children?: ReactNode }) {
  const st = useSt();
  const [bg, bd, fg, icon] = toneOf(useColors(), tone);
  return (
    <View style={[st.callout, { backgroundColor: bg, borderColor: bd }]} accessibilityRole={tone === "info" ? undefined : "alert"}>
      <Icon name={icon} size={18} color={fg} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[st.calloutTitle, { color: fg }]}>{title}</Text>
        {typeof children === "string" ? <Text style={[st.calloutText, { color: fg }]}>{children}</Text> : children}
      </View>
    </View>
  );
}

// What a mastery check asks, before it starts.
export function CheckIntro({ lab, onStart, children }: { lab: LabInfo; onStart: () => void; children?: ReactNode }) {
  const st = useSt();
  return (
    <Panel title="Mastery check">
      <Text style={st.muted}>{lab.mastery}</Text>
      {children}
      <Text style={st.muted}>There are no hints here and nothing is marked until you ask. Miss anything and you will be shown what, to practise before trying again.</Text>
      <Button kind="primary" label="Start the check" onPress={onStart} testID="check-start" />
    </Panel>
  );
}

// How a mastery check ended: passed, or what to go back to.
export function Verdict({ passed, lab, score, children, onAgain }: { passed: boolean; lab: LabInfo; score?: string; children?: ReactNode; onAgain: () => void }) {
  const st = useSt();
  return (
    <Panel>
      <Callout tone={passed ? "success" : "warning"} title={passed ? `Mastered: ${lab.name}` : "Not yet"}>
        {passed
          ? "You did all of it unaided and without a slip. That is what the examination, and a real computer, ask of you."
          : `Mastery is everything right, unaided, in one go. ${lab.mastery}`}
      </Callout>
      {score ? <Text style={st.score}>{score}</Text> : null}
      {children}
      <Button kind={passed ? "outline" : "primary"} icon="reset" label={passed ? "Take it again" : "Try the check again"} onPress={onAgain} />
    </Panel>
  );
}

/** Each part of a check, with what was not right under it. */
export function Missed({ items }: { items: { what: string; right: boolean; detail?: ReactNode }[] }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={{ gap: 10 }}>
      {items.map((m, i) => (
        <View key={i} style={st.missed}>
          <Icon name={m.right ? "check" : "x"} size={18} color={m.right ? colors.ok : colors.danger} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={st.text}><Text style={{ fontWeight: "700" }}>{m.what}</Text>{m.right ? " Right." : " Not right."}</Text>
            {!m.right && m.detail ? (typeof m.detail === "string" ? <Text style={st.muted}>{m.detail}</Text> : m.detail) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** A list of choices as big buttons (a radio group): one is picked. */
export function Choices({ options, chosen, onChoose, disabled, label, marks }: {
  options: readonly { value: string; label: string }[]; chosen: string | undefined; onChoose: (v: string) => void; disabled?: boolean; label: string;
  /** After answering in practice: the right one and the wrong pick, coloured. */
  marks?: { right: string; wrong?: string };
}) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = chosen === o.value;
        const right = marks?.right === o.value;
        const wrong = marks?.wrong === o.value;
        return (
          <Pressable key={o.value} disabled={disabled} onPress={() => { tap(); onChoose(o.value); }}
            style={[st.choice, on && st.choiceOn, right && st.choiceRight, wrong && st.choiceWrong]}
            accessibilityRole="radio" accessibilityState={{ checked: on, disabled }}>
            <View style={[st.dot, on && { borderColor: colors.primary }]}>{on ? <View style={st.dotIn} /> : null}</View>
            <Text style={st.choiceText}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The labs' shared text styles: `const t = useLabText()`, then `t.body`. */
export const useLabText = makeStyles((colors) => ({
  h: { color: colors.text, fontSize: 18, fontWeight: "800" },
  ask: { color: colors.text, fontSize: 17, fontWeight: "700", lineHeight: 24 },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 22 },
  muted: { color: colors.muted, fontSize: 14.5, lineHeight: 20 },
  micro: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  mono: { fontFamily: "monospace", fontVariant: ["tabular-nums"] },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));

const useSt = makeStyles((colors) => ({
  head: { paddingHorizontal: gutter, gap: 8, marginBottom: 10 },
  summary: { color: colors.muted, fontSize: 15, lineHeight: 21 },
  phone: { color: colors.subtle, fontSize: 13.5, lineHeight: 19 },
  tabs: { paddingHorizontal: gutter, gap: 8, paddingBottom: 4 },
  tab: { height: 40, paddingHorizontal: 15, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, justifyContent: "center" },
  tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { color: colors.muted, fontWeight: "700", fontSize: 14.5 },
  tabTextOn: { color: colors.primaryFg },
  body: { paddingHorizontal: gutter, gap: 14, marginTop: 12 },
  panel: { backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 12, ...colors.shadow },
  micro: { color: colors.subtle, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
  h: { color: colors.text, fontSize: 18, fontWeight: "800" },
  muted: { color: colors.muted, fontSize: 14.5, lineHeight: 20 },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  callout: { flexDirection: "row", gap: 10, borderWidth: 1, borderRadius: 12, padding: 12 },
  calloutTitle: { fontSize: 15, fontWeight: "700", lineHeight: 20 },
  calloutText: { fontSize: 14.5, lineHeight: 20 },
  score: { color: colors.text, fontSize: 30, fontWeight: "800" },
  missed: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  choice: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  choiceOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceRight: { borderColor: colors.okBd, backgroundColor: colors.okBg },
  choiceWrong: { borderColor: colors.dangerBd, backgroundColor: colors.dangerBg },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  dotIn: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  choiceText: { flex: 1, color: colors.text, fontSize: 15.5, lineHeight: 21 },
}));
