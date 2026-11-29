// One session in a list (Home's recent sessions, History), as the website's
// SessionList draws it: what kind it was (Practice, Mock exam, CBT
// practice) and when, its score or how far it got, a bar of how far it got
// (right, then answered), and a tap to carry on or see the result.
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

import type { SessionItem } from "@/api/prep";
import { Icon } from "@/components/Icon";
import { Badge, tap } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { clockLabel } from "./player";
import { sessionRoute, sessionScore } from "./progress";
import { useLargeText } from "@/lib/largeText";

export function when(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** The website's name for a session's kind. */
export function kindOf(s: Pick<SessionItem, "kind" | "mode">): string {
  return s.kind === "cbt" ? "CBT practice" : s.mode === "mock" ? "Mock exam" : "Practice";
}

/** The row's line under its title: the kind (left out when the title is
 * only that: "Practice · Practice" says nothing), the date, the score. The
 * date is when it finished, else when it began, as on the website. */
export function sessionLine(s: SessionItem): string {
  const kind = kindOf(s);
  return `${plainTitle(s.title) === kind ? "" : `${kind} · `}${when(s.finished_at ?? s.created_at)} · ${sessionScore(s)}`;
}

/** An open timed session's time left by the server's clock ("12:30
 * left", "Time up" in the minute's grace before the server finishes it);
 * "" when finished or untimed. */
export function leftLine(s: Pick<SessionItem, "finished_at" | "left_seconds">): string {
  if (s.finished_at || s.left_seconds == null) return "";
  return s.left_seconds > 0 ? `${clockLabel(s.left_seconds)} left` : "Time up";
}

/** The bar's two shares of the session's questions: right, and answered
 * but not right, so one bar says both how far it got and how well. */
export function barShares(s: Pick<SessionItem, "questions" | "answered" | "correct">): { right: number; seen: number } {
  if (!s.questions) return { right: 0, seen: 0 };
  const right = Math.min(1, (s.correct ?? 0) / s.questions);
  return { right, seen: Math.max(0, Math.min(1, s.answered / s.questions) - right) };
}

/** timeLeft: an open timed session also says its time left (Mock exams). */
export function SessionRow({ s, last, timeLeft }: { s: SessionItem; last?: boolean; timeLeft?: boolean }) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const pct = s.finished_at && s.questions && s.correct !== null ? Math.round((s.correct * 100) / s.questions) : null;
  const bar = barShares(s);
  const left = timeLeft ? leftLine(s) : "";
  // The score or "Carry on": at the right, or under the words when the
  // phone's text is large, so a title keeps the row's width (at 200% it
  // broke "Investigat/e" mid-word beside "Carry on").
  const large = useLargeText();
  const state = pct !== null ? <Badge label={`${pct}%`} tone={pct >= 70 ? "ok" : pct >= 50 ? "warn" : "danger"} />
    : <Text style={st.carry}>Carry on</Text>;
  return (
    <Pressable onPress={() => { tap(); router.push(sessionRoute(s) as never); }} accessibilityRole="button" testID={`session-${s.id}`}
      style={({ pressed }) => [st.row, !last && st.line, pressed && { backgroundColor: colors.well }]}>
      <View style={[st.icon, { backgroundColor: b.soft }]}>
        <Icon name={s.kind === "cbt" ? "calc" : s.mode === "mock" ? "timer" : "target"} size={20} color={b.primary} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={st.title} numberOfLines={large ? 4 : 2}>{plainTitle(s.title)}</Text>
        <Text style={st.sub} numberOfLines={large ? 4 : 2}>{left ? `${sessionLine(s)} · ${left}` : sessionLine(s)}</Text>
        {large ? <View style={{ alignItems: "flex-start", marginTop: 2 }}>{state}</View> : null}
        <View style={st.bar} testID={`session-bar-${s.id}`}>
          <View style={{ flex: bar.right, backgroundColor: colors.ok }} />
          <View style={{ flex: bar.seen, backgroundColor: b.primary, opacity: 0.35 }} />
          <View style={{ flex: Math.max(0, 1 - bar.right - bar.seen) }} />
        </View>
      </View>
      {large ? null : state}
      <Icon name="right" size={18} color={colors.subtle} />
    </Pressable>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  line: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.muted, fontSize: 13.5, lineHeight: 18 },
  bar: { flexDirection: "row", height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: colors.well, marginTop: 5 },
  carry: { color: colors.goldInk, fontWeight: "700", fontSize: 13 },
}));
