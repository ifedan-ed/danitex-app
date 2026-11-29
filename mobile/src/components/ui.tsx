// The app's shared pieces, in the style of PedsHub's app (the owner's standard
// for danitex: native polish, as PedsHub): buttons, chips, a segmented
// control, cards, rows, section titles, badges, empty, loading and error
// states, and the toast that confirms a tap. Colours come from lib/theme and
// the brand (lib/brand), never written into a screen, and follow the phone's
// light or dark setting (useColors, makeStyles).
import { cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { ActivityIndicator, Animated, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import * as Haptics from "expo-haptics";

import { useBrand, type Brand } from "@/lib/brand";
import { contrast, gutter, makeStyles, radius, useColors, type Palette } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { plainTitle } from "@/features/shared/plainMath";
import { useLargeText } from "@/lib/largeText";

/** A light tick under the finger on a tap (phones only). */
export function tap() {
  if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
}

type Kind = "primary" | "quiet" | "outline" | "danger" | "success";

function look(kind: Kind, b: Brand, colors: Palette): { box: ViewStyle; text: string } {
  switch (kind) {
    case "primary": return { box: { backgroundColor: b.primary, borderColor: b.primary }, text: b.onPrimary };
    case "outline": return { box: { backgroundColor: "transparent", borderColor: b.primary }, text: b.primary };
    case "danger": return { box: { backgroundColor: colors.dangerBg, borderColor: colors.dangerBd }, text: colors.dangerFg };
    case "success": return { box: { backgroundColor: colors.ok, borderColor: colors.ok }, text: contrast(colors.ok, "#ffffff") >= 4.5 ? "#ffffff" : colors.bg };
    default: return { box: { backgroundColor: colors.card, borderColor: colors.border }, text: colors.text };
  }
}

export function Button({ label, icon, kind = "quiet", onPress, disabled, busy, small, iconOnly, lines = 1, style, testID, accessibilityLabel, maxScale }: {
  label: string; icon?: IconName; kind?: Kind; onPress?: () => void; disabled?: boolean; busy?: boolean; small?: boolean;
  /** The most the label grows with the phone's text size (a button in a
   * fixed bar: lib/largeText BAR_TEXT_SCALE); unbounded when left out. */
  maxScale?: number;
  /** Lines the label may take: 2 for a long one (a bench's "Stand the bottle
   * in its tray with the tongs") that would otherwise be cut short. */
  lines?: number;
  /** Draw the icon alone, the label kept for screen readers: for a row of
   * buttons too narrow for every word ("Previ…" on an iPhone). */
  iconOnly?: boolean;
  style?: StyleProp<ViewStyle>; testID?: string; accessibilityLabel?: string;
}) {
  const st = useSt();
  const l = look(kind, useBrand(), useColors());
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [st.btn, small && st.btnSmall, l.box, (disabled || busy) && { opacity: 0.55 }, pressed && { opacity: 0.85 }, style]}
    >
      {busy ? <ActivityIndicator color={l.text} /> : icon ? <Icon name={icon} size={small ? 18 : 20} color={l.text} /> : null}
      {iconOnly && icon ? null : <Text style={[st.btnText, small && { fontSize: 14.5 }, { color: l.text }, lines > 1 && st.btnTextWrap]} numberOfLines={lines} maxFontSizeMultiplier={maxScale}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({ label, on, icon, onPress, count, testID }: { label: string; on?: boolean; icon?: IconName; onPress?: () => void; count?: number; testID?: string }) {
  const b = useBrand();
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable testID={testID} onPress={() => { tap(); onPress?.(); }} style={[st.chip, on && { borderColor: b.primary, backgroundColor: b.soft }]}
      accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      {icon ? <Icon name={icon} size={16} color={on ? b.primary : colors.muted} /> : null}
      <Text style={[st.chipText, on && { color: b.primary }]}>{label}</Text>
      {count != null ? <Text style={[st.chipCount, on && { color: b.primary }]}>{count.toLocaleString()}</Text> : null}
    </Pressable>
  );
}

/** A segmented switch. Segments are equal unless `fit`: then each is as
 * wide as its label needs, for a row where one label is much longer than
 * the others (the calculator's Scientific beside Basic and Graph). */
export function Segmented<T extends string>({ value, options, onChange, fit = false }: { value: T; options: [T, string][]; onChange: (v: T) => void; fit?: boolean }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.seg} accessibilityRole="tablist">
      {options.map(([v, label]) => (
        <Pressable key={v} onPress={() => { if (v !== value) { tap(); onChange(v); } }} style={[st.segBtn, fit && st.segFit, v === value && st.segOn]}
          accessibilityRole="tab" accessibilityState={{ selected: v === value }}>
          {/* One line, shrunk a little where it must: a button is one line
              high, and on a narrow Android phone (320 to 360 points) the
              calculator's "Scientific", beside Deg and Rad, broke into
              "Scienti / fic" (walkthrough 2026-11-28). Android shrinks
              without a floor (minimumFontScale is the iPhone's), so a row
              that is short of room also passes `fit`. */}
          <Text style={[st.segText, v === value && { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Card({ children, style, onPress, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; testID?: string }) {
  const st = useSt();
  if (onPress) {
    return (
      <Pressable testID={testID} accessibilityRole="button" onPress={() => { tap(); onPress(); }}
        style={({ pressed }) => [st.card, pressed && { opacity: 0.92 }, style]}>{children}</Pressable>
    );
  }
  return <View testID={testID} style={[st.card, style]}>{children}</View>;
}

/** A list row: an icon in a soft square, a title, a line under it, and what
 * sits at the right (a value, a badge, the chevron when it opens something). */
export function Row({ icon, title, sub, right, onPress, testID, last }: {
  icon?: IconName; title: string; sub?: string | null; right?: ReactNode; onPress?: () => void; testID?: string; last?: boolean;
}) {
  const b = useBrand();
  const st = useSt();
  const colors = useColors();
  // Large text: what is at the right goes under the words, which then have
  // the row's width ("How scientists …" beside a Video badge at 200%).
  const large = useLargeText();
  const body = (
    <>
      {icon ? <View style={[st.rowIcon, { backgroundColor: b.soft }]}><Icon name={icon} size={20} color={b.primary} /></View> : null}
      <View style={{ flex: 1, minWidth: 0, gap: large && right ? 6 : 0 }}>
        <Text style={st.rowTitle} numberOfLines={large ? 4 : 2}>{plainTitle(title)}</Text>
        {sub ? <Text style={st.rowSub} numberOfLines={large ? 4 : 2}>{plainTitle(sub)}</Text> : null}
        {large && right ? <View style={{ alignItems: "flex-start" }}>{right}</View> : null}
      </View>
      {large ? null : centred(right)}
      {onPress ? <Icon name="right" size={18} color={colors.subtle} /> : null}
    </>
  );
  if (!onPress) return <View testID={testID} style={[st.row, !last && st.rowLine]}>{body}</View>;
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [st.row, !last && st.rowLine, pressed && { backgroundColor: colors.well }]}>{body}</Pressable>
  );
}

/** A Badge at a row's right, centred with the title and the chevron. A
 * Badge keeps to the start of its line (alignSelf flex-start, so it does
 * not stretch across a card), which in a row is the top: the Practicals
 * counts sat above their names (walkthrough 2026-11-15). */
function centred(right: ReactNode): ReactNode {
  if (!isValidElement(right) || right.type !== Badge) return right;
  const badge = right as ReactElement<{ style?: StyleProp<ViewStyle> }>;
  return cloneElement(badge, { style: [{ alignSelf: "center" }, badge.props.style] });
}

/** Rows grouped on one white card, as iOS settings are. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const st = useSt();
  return <View style={[st.group, style]}>{children}</View>;
}

/** One row of a Group drawn by a FlatList, which renders rows one at a
 * time: the first rounds the card's top, the last its foot, so a long list
 * looks like a Group while only the rows on screen are drawn. */
export function GroupItem({ children, first, last }: { children: ReactNode; first: boolean; last: boolean }) {
  const st = useSt();
  return <View style={[st.groupItem, first && st.groupFirst, last && st.groupLast, !last && st.rowLine]}>{children}</View>;
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  const st = useSt();
  return (
    <View style={st.sec}>
      <Text style={st.secTitle} accessibilityRole="header">{plainTitle(title)}</Text>
      {right}
    </View>
  );
}

type Tone = "ok" | "danger" | "warn" | "info" | "neutral" | "brand";

/** A small coloured label: a status, a count, a grade. */
export function Badge({ label, tone = "neutral", style }: { label: string; tone?: Tone; style?: StyleProp<ViewStyle> }) {
  const b = useBrand();
  const st = useSt();
  const colors = useColors();
  const t: Record<Tone, [string, string]> = {
    ok: [colors.okBg, colors.okFg], danger: [colors.dangerBg, colors.dangerFg], warn: [colors.warnBg, colors.warnFg],
    info: [colors.infoBg, colors.infoFg], neutral: [colors.well, colors.muted], brand: [b.soft, b.primary],
  };
  return (
    <View style={[st.badge, { backgroundColor: t[tone][0] }, style]}>
      <Text style={[st.badgeText, { color: t[tone][1] }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function Empty({ title, text, icon, action }: { title: string; text?: string; icon?: IconName; action?: ReactNode }) {
  const st = useSt();
  const colors = useColors();
  return (
    <View style={st.empty}>
      {icon ? <View style={st.emptyIcon}><Icon name={icon} size={30} color={colors.subtle} /></View> : null}
      <Text style={st.emptyTitle}>{title}</Text>
      {text ? <Text style={st.emptyText}>{text}</Text> : null}
      {action}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const st = useSt();
  return (
    <View style={st.err} accessibilityRole="alert">
      <Text style={st.errText}>{message}</Text>
      {onRetry ? <Button small label="Try again" icon="refresh" onPress={onRetry} style={{ alignSelf: "flex-start", marginTop: 10 }} /> : null}
    </View>
  );
}

/** A note on a soft ground: information, a warning, or good news. */
export function Note({ text, tone = "info", style, testID }: { text: string; tone?: "info" | "warn" | "ok"; style?: StyleProp<ViewStyle>; testID?: string }) {
  const st = useSt();
  const colors = useColors();
  const t = { info: [colors.infoBg, colors.infoBd, colors.infoFg], warn: [colors.warnBg, colors.warnBd, colors.warnFg], ok: [colors.okBg, colors.okBd, colors.okFg] }[tone];
  return (
    <View style={[st.note, { backgroundColor: t[0], borderColor: t[1] }, style]} testID={testID}>
      <Text style={{ color: t[2], fontSize: 14.5, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const b = useBrand();
  const colors = useColors();
  return (
    <View style={{ padding: 40, alignItems: "center", gap: 10 }}>
      <ActivityIndicator color={b.primary} />
      {label ? <Text style={{ color: colors.muted }}>{label}</Text> : null}
    </View>
  );
}

/** A big number with its label, for the tops of Home and results. */
export function Stat({ value, label, tone, style }: { value: string; label: string; tone?: string; style?: StyleProp<ViewStyle> }) {
  const st = useSt();
  return (
    <View style={[st.stat, style]}>
      <Text style={[st.statValue, tone ? { color: tone } : null]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={st.statLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

/** A thin bar showing a share (0 to 1). */
export function Bar({ value, colour, style }: { value: number; colour?: string; style?: StyleProp<ViewStyle> }) {
  const b = useBrand();
  const st = useSt();
  const pct = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View style={[st.bar, style]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}>
      <View style={[st.barFill, { width: `${pct * 100}%`, backgroundColor: colour || b.primary }]} />
    </View>
  );
}

/** The app's text styles, in the scheme on screen: `const tx = useText()`,
 * then `style={tx.body}`. */
export const useText = makeStyles((c): Record<"h1" | "h2" | "body" | "muted" | "small" | "label", TextStyle> => ({
  h1: { color: c.text, fontSize: 28, fontWeight: "800", letterSpacing: -0.5 },
  h2: { color: c.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.2 },
  body: { color: c.text, fontSize: 16, lineHeight: 23 },
  muted: { color: c.muted, fontSize: 14.5, lineHeight: 20 },
  small: { color: c.subtle, fontSize: 13, lineHeight: 18 },
  label: { color: c.muted, fontSize: 12.5, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase" },
}));

// --- toasts ----------------------------------------------------------------

type ToastFn = (message: string, opts?: { error?: boolean }) => void;
const ToastContext = createContext<ToastFn>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastHost({ children }: { children: ReactNode }) {
  const st = useSt();
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  const show = useCallback<ToastFn>((t, opts) => {
    // A request that finishes after the host has gone (signing out, a test
    // that has ended) still calls this; its fade would then run against
    // nothing, and its timer would outlive the host. learn-listen's suite
    // failed on exactly that timer, left by an earlier suite's late answer.
    if (!alive.current) return;
    setMsg({ text: t, error: opts?.error });
    if (timer.current) clearTimeout(timer.current);
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== "web" }).start();
    timer.current = setTimeout(() => {
      if (!alive.current) return;
      try {
        Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== "web" }).start(() => setMsg(null));
      } catch {
        // The JavaScript runtime the host lived in has been torn down (a
        // test file that ended with a toast still showing): nothing is left
        // to fade, and throwing here failed whichever suite ran next.
      }
    }, 2800);
    if (opts?.error && Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }, [opacity]);
  // A toast still showing when the host goes (signing out) has nothing
  // left to fade: its timer is dropped with it.
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; if (timer.current) clearTimeout(timer.current); };
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {msg ? (
        <Animated.View pointerEvents="none" style={[st.toast, msg.error && st.toastErr, { opacity }]} accessibilityLiveRegion="polite">
          <Text style={[st.toastText, msg.error && st.toastErrText]}>{msg.text}</Text>
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

/** The shared pieces' styles, for a screen that lays out its own row or
 * group the same way (`const ui = useUiStyles()`). */
export const useUiStyles = makeStyles((colors) => ({
  // Never wider than its row: a long label in a wrapping row of keys ran
  // past the card and the screen's edge (the GM counter bench); it shrinks
  // and ends in "…" (or wraps, with `lines`) instead.
  btn: { maxWidth: "100%", minHeight: 50, borderRadius: 12, borderWidth: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  btnSmall: { minHeight: 40, borderRadius: 10, paddingHorizontal: 12 },
  btnText: { flexShrink: 1, fontSize: 16, fontWeight: "700" },
  btnTextWrap: { textAlign: "center", paddingVertical: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 38, paddingHorizontal: 13, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  chipText: { color: colors.muted, fontWeight: "600", fontSize: 14.5 },
  chipCount: { color: colors.subtle, fontWeight: "700", fontSize: 13 },
  seg: { flexDirection: "row", backgroundColor: colors.pressed, borderRadius: 12, padding: 3, gap: 3 },
  segBtn: { flex: 1, height: 38, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  // Grows from its label's own width rather than an equal share.
  // (flex unset: React Native's flex: 1 means a basis of 0 and wins over
  // flexBasis, so every segment stayed an equal share.)
  segFit: { flex: undefined, flexGrow: 1, flexShrink: 1, flexBasis: "auto" },
  segOn: { backgroundColor: colors.card, ...colors.shadow },
  segText: { color: colors.muted, fontWeight: "700", fontSize: 14.5 },
  card: { backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: 14, ...colors.shadow },
  group: { backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.line, overflow: "hidden", marginHorizontal: gutter, ...colors.shadow },
  groupItem: { backgroundColor: colors.card, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.line, overflow: "hidden", marginHorizontal: gutter },
  groupFirst: { borderTopWidth: 1, borderTopLeftRadius: radius, borderTopRightRadius: radius },
  groupLast: { borderBottomWidth: 1, borderBottomLeftRadius: radius, borderBottomRightRadius: radius },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12, minHeight: 56 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: 16, fontWeight: "600" },
  rowSub: { color: colors.muted, fontSize: 13.5, marginTop: 2, lineHeight: 18 },
  sec: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter, marginTop: 24, marginBottom: 10 },
  secTitle: { color: colors.text, fontSize: 18, fontWeight: "800" },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  badgeText: { fontSize: 12.5, fontWeight: "700" },
  empty: { alignItems: "center", padding: 30, gap: 8 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.well, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  emptyTitle: { color: colors.text, fontSize: 17, fontWeight: "700", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 14.5, textAlign: "center", lineHeight: 20, maxWidth: 320 },
  err: { margin: gutter, padding: 14, borderRadius: 12, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBd },
  errText: { color: colors.dangerFg, fontSize: 15 },
  note: { borderWidth: 1, borderRadius: 12, padding: 12 },
  stat: { flex: 1, backgroundColor: colors.card, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: 14, ...colors.shadow },
  statValue: { color: colors.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  statLabel: { color: colors.muted, fontSize: 13, marginTop: 2 },
  bar: { height: 8, borderRadius: 4, backgroundColor: colors.pressed, overflow: "hidden" },
  barFill: { height: 8, borderRadius: 4 },
  toast: { position: "absolute", bottom: 100, left: 20, right: 20, backgroundColor: colors.primaryDeep, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, alignItems: "center" },
  toastErr: { backgroundColor: colors.danger },
  toastText: { color: "#ffffff", fontSize: 15, fontWeight: "600", textAlign: "center" },
  toastErrText: { color: colors.onDanger },
}));
const useSt = useUiStyles;
