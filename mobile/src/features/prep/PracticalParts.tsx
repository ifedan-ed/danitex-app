// Pieces of a practical card that the website draws and the phone had
// left out (web/src/prep/PracticalCard.tsx): the apparatus with its
// labelled pictures, a 0/1 cell chosen with a tap, and what a walk-through
// says of a step. Kept out of PracticalCard.tsx so the card stays the
// layout and these stay small enough to test one at a time.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";

import type { Practical, Told } from "@/api/prep";
import { headersFor } from "@/api/client";
import { MathText } from "@/components/MathText";
import { tap } from "@/components/ui";
import { plainMath } from "@/features/shared/plainMath";
import { useRoomWidth } from "@/lib/page";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { ZoomFrame } from "@/features/learn/ZoomView";
import { questionImageUrl } from "./QuestionImage";

type Item = NonNullable<Practical["apparatus"]>[number];

/** The apparatus as named pills, then each item that has a picture drawn
 * with its labels where the editor put them. `bench` heads it "On your
 * bench", as the website does for a lab with a guide. */
export function Apparatus({ items, bench = false }: { items: readonly Item[] | null | undefined; bench?: boolean }) {
  const st = useSt();
  const list = items ?? [];
  if (list.length === 0) return null;
  const pictured = list.filter((a) => a.image_key);
  return (
    <View style={{ gap: 8, marginTop: 14 }}>
      <Text style={st.sec}>{bench ? "On your bench" : "Apparatus"}</Text>
      <View style={st.pills}>
        {list.map((a, i) => <View key={i} style={st.pill}><MathText text={a.name} style={st.pillText} /></View>)}
      </View>
      {pictured.map((a, i) => <ApparatusPicture key={i} item={a} />)}
    </View>
  );
}

/** One item's labelled picture. The labels are laid on it at their places
 * (percentages of the picture) and listed in the caption too, so the
 * diagram still reads when the picture cannot be had; a tap opens it to
 * the full width of the screen, labels and all. */
export function ApparatusPicture({ item }: { item: Item }) {
  const st = useSt();
  const screen = useRoomWidth();
  const [failed, setFailed] = useState(false);
  // Width over height, once the picture has loaded; 4:3 holds its room
  // until then so the card does not jump.
  const [ratio, setRatio] = useState(4 / 3);
  const [open, setOpen] = useState(false);
  const labels = item.labels ?? [];
  const alt = plainMath(item.image_alt ?? item.name);
  const uri = questionImageUrl(item.image_key ?? "");
  const caption = labels.length ? `${plainMath(item.name)} · labelled: ${labels.map((l) => plainMath(l.text)).join(", ")}` : plainMath(item.name);
  const picture = (w: number) => (
    <View style={[st.paper, { width: w, height: w / ratio }]}>
      <Image source={{ uri, headers: headersFor(uri) }} style={StyleSheet.absoluteFill} contentFit="contain" transition={120}
        accessibilityLabel={alt} onError={() => setFailed(true)}
        onLoad={(e) => { if (e.source.width > 0 && e.source.height > 0) setRatio(e.source.width / e.source.height); }} />
      {labels.map((l, i) => (
        <View key={i} style={[st.tag, { left: `${l.x}%`, top: `${l.y}%` }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={st.tagText} numberOfLines={2}>{plainMath(l.text)}</Text>
        </View>
      ))}
    </View>
  );
  if (failed) {
    return <View style={st.missing} accessibilityRole="image" accessibilityLabel={alt}><Text style={st.caption}>{caption}</Text></View>;
  }
  return (
    <View style={st.figure} testID="apparatus-picture">
      <Pressable onPress={() => { tap(); setOpen(true); }} accessibilityRole="imagebutton" accessibilityLabel={`${alt}. Open larger`}
        style={{ alignSelf: "stretch", alignItems: "center" }}>
        {picture(Math.min(screen - 72, 420))}
      </Pressable>
      <Text style={st.caption}>{caption}</Text>
      {/* The app's one picture frame (ZoomView): the same ✕, tap-outside,
          swipe down and Back as a lesson's pictures; the picture as wide as
          the room allows without running past its height. */}
      <ZoomFrame visible={open} onClose={() => setOpen(false)} caption={caption}>
        {(room) => picture(Math.min(room.width, room.height * ratio))}
      </ZoomFrame>
    </View>
  );
}

/** A 0/1 cell (a column of kind "bit": logic gates, binary): chosen with a
 * tap, which is quicker than the number pad and cannot be anything else. */
export function BitCell({ value, onChange, label, disabled }: { value: string; onChange: (v: string) => void; label: string; disabled?: boolean }) {
  const st = useSt();
  return (
    <View style={st.bits} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {["0", "1"].map((b) => {
        const on = value === b;
        return (
          <Pressable key={b} disabled={disabled} onPress={() => { tap(); onChange(b); }} style={[st.bit, on && st.bitOn]}
            accessibilityRole="radio" accessibilityState={{ selected: on, disabled }} accessibilityLabel={`${label}: ${b}`} testID={`bit-${label}-${b}`}>
            <Text style={[st.bitText, on && st.bitTextOn]}>{b}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** What a walk-through says of one step, as the website's StepTold: right,
 * not yet, or (where danitex has no one right answer) compare it yourself;
 * what the step is for, the nudge when it is wrong, and the value looked
 * for. A part danitex cannot check is never called wrong. */
export function StepTold({ told, targets }: { told: Told; targets?: readonly string[] }) {
  const colors = useColors();
  const st = useSt();
  const tone = !told.checked ? "info" : told.right ? "ok" : "warn";
  const title = !told.checked ? "Compare it yourself" : told.right ? "That is it" : "Not yet";
  const t = { info: [colors.infoBg, colors.infoBd, colors.infoFg], warn: [colors.warnBg, colors.warnBd, colors.warnFg], ok: [colors.okBg, colors.okBd, colors.okFg] }[tone];
  const looking = lookingFor(told);
  return (
    <View style={[st.told, { backgroundColor: t[0], borderColor: t[1] }]} accessibilityLiveRegion="polite" testID="step-told">
      <Text style={[st.toldTitle, { color: t[2] }]}>{title}</Text>
      {told.teach ? <MathText text={told.teach} style={st.toldText} /> : null}
      {!told.right && told.hint ? <MathText text={told.hint} style={st.toldText} /> : null}
      {told.checked && targets && told.cells ? (
        <Text style={st.toldText}>{`${targets.map((c, k) => `${c} ${told.cells?.[k] ? "right" : "not yet"}`).join("; ")}.`}</Text>
      ) : null}
      {looking ? <Text style={st.toldText}>{looking}</Text> : null}
    </View>
  );
}

/** "Looking for 0.25 s." when a checked step has a value to show: its
 * text answer, or its number with the unit. */
export function lookingFor(told: Told): string {
  if (!told.checked) return "";
  if (told.expected_text) return `Looking for ${told.expected_text}.`;
  if (told.expected !== null && told.expected !== undefined) return `Looking for ${told.expected}${told.unit ? ` ${plainMath(told.unit)}` : ""}.`;
  return "";
}

const useSt = makeStyles((colors) => ({
  sec: { color: colors.text, fontSize: 15, fontWeight: "800" },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  pill: { maxWidth: "100%", backgroundColor: colors.well, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  pillText: { color: colors.text, fontSize: 13.5, lineHeight: 19 },
  figure: { gap: 6, alignItems: "center", paddingVertical: 4 },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 18, textAlign: "center", alignSelf: "stretch" },
  missing: { padding: 14, borderRadius: 10, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, backgroundColor: colors.well },
  // The picture is drawn as on paper, white in both schemes (a diagram's
  // dark ink would vanish on a dark card), and its labels are paper too:
  // nearly white tags in the light palette's border and the paper's ink.
  paper: { backgroundColor: colors.paper, borderRadius: 8 },
  tag: { position: "absolute", maxWidth: 140, transform: [{ translateX: -4 }, { translateY: -10 }], paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: "rgba(255,255,255,0.94)", borderWidth: 1, borderColor: palettes.light.borderStrong },
  tagText: { color: colors.paperInk, fontSize: 11.5, fontWeight: "700" },
  bits: { flexDirection: "row", gap: 6 },
  bit: { flex: 1, minWidth: 44, minHeight: 46, borderRadius: 10, borderWidth: 1.5, borderColor: colors.borderStrong, backgroundColor: colors.input, alignItems: "center", justifyContent: "center" },
  bitOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  bitText: { color: colors.text, fontSize: 17, fontWeight: "700", fontVariant: ["tabular-nums"] },
  bitTextOn: { color: colors.primaryFg },
  told: { gap: 4, padding: 12, borderRadius: 12, borderWidth: 1 },
  toldTitle: { fontSize: 14.5, fontWeight: "800" },
  toldText: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
}));
