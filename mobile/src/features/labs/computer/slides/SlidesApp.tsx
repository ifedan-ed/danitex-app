// The presentation program on a phone (web/src/complabs/slides/SlidesApp.tsx):
// a ribbon, the strip of slides with the slide being worked on (or the
// slide sorter), and the slide show, on the website's deck (deck.ts).
//
// What a finger changes is small here. A slide's placeholders are typed in
// where they stand. The lists a desktop ribbon drops down (layouts,
// transitions) are sheets with every choice in sight. Slides are put in
// order with Move earlier and Move later, where a mouse would also drag
// them. In the show a tap is the click that brings the next slide.
import { useEffect, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Circle, Ellipse, Path, Rect } from "react-native-svg";

import { Icon, type IconName } from "@/components/Icon";
import { Button, Segmented, tap } from "@/components/ui";
import { makeStyles, palettes, useColors } from "@/lib/theme";
import { DialogChoice, LabDialog } from "../Dialog";
import {
  addSlide, advance, back, change, deleteSlide, duplicate, endShow, has, insertPicture, layouts, move, pictures, points, select, setView, startShow, transitionAll, transitions,
  type Deck, type Layout, type Picture, type Slide, type Transition,
} from "./deck";

/** The pictures in the lab's Pictures folder, drawn for danitex. */
export function PictureArt({ picture }: { picture: Picture }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" accessibilityLabel={pictures[picture]}>
      {picture === "school" ? (
        <>
          <Rect width="160" height="100" fill="#bfe0f5" /><Rect y="78" width="160" height="22" fill="#7cc47f" /><Rect x="30" y="40" width="100" height="40" fill="#f3e2c2" />
          <Path d="M24 42 L80 16 L136 42z" fill="#b5533c" /><Rect x="72" y="56" width="16" height="24" fill="#8a6a4a" />
          {[40, 56, 96, 112].map((x) => <Rect key={x} x={x} y="50" width="10" height="12" fill="#4fa3e0" />)}
          <Path d="M80 16 v-10 h10 v6 h-10" fill="#2f7d5b" stroke="#2f7d5b" />
        </>
      ) : null}
      {picture === "computer" ? (
        <>
          <Rect width="160" height="100" fill="#e9edf0" /><Rect x="34" y="14" width="92" height="56" rx="4" fill="#232a2f" /><Rect x="40" y="20" width="80" height="44" fill="#2d6fb3" />
          <Rect x="72" y="70" width="16" height="10" fill="#8f9ba3" /><Rect x="56" y="80" width="48" height="5" rx="2" fill="#8f9ba3" />
          <Rect x="46" y="27" width="34" height="4" fill="#fff" opacity={0.8} /><Rect x="46" y="35" width="50" height="4" fill="#fff" opacity={0.5} />
        </>
      ) : null}
      {picture === "chart" ? (
        <>
          <Rect width="160" height="100" fill="#fff" /><Path d="M26 12 V82 H146" fill="none" stroke="#56636b" strokeWidth={2} />
          {([[38, 30], [62, 52], [86, 20], [110, 44]] as const).map(([x, h]) => <Rect key={x} x={x} y={82 - h} width="16" height={h} fill="#2a78d6" />)}
        </>
      ) : null}
      {picture === "globe" ? (
        <>
          <Rect width="160" height="100" fill="#0d2740" /><Circle cx="80" cy="50" r="36" fill="#4fa3e0" />
          <Path d="M62 30 q14 -8 22 4 q-4 14 -14 12 q-10 6 -8 -16z M88 54 q16 -4 18 10 q-10 16 -20 6z" fill="#7cc47f" /><Ellipse cx="80" cy="50" rx="36" ry="36" fill="none" stroke="#bfe0f5" />
        </>
      ) : null}
      {picture === "book" ? (
        <>
          <Rect width="160" height="100" fill="#f3e2c2" /><Rect x="36" y="56" width="88" height="14" fill="#b5533c" /><Rect x="44" y="42" width="80" height="14" fill="#2d6fb3" />
          <Rect x="40" y="28" width="76" height="14" fill="#2f7d5b" /><Rect x="30" y="70" width="100" height="5" fill="#8a6a4a" />
        </>
      ) : null}
    </Svg>
  );
}

type Patch = Partial<Pick<Slide, "title" | "subtitle" | "bullets">>;

/** One slide, 16 to 9, at any width: its text scales with it, so a
 * thumbnail is the slide in small. With `onEdit` its placeholders can be
 * typed in. */
export function SlideView({ slide, width, onEdit, onPicture, label }: { slide: Slide; width: number; onEdit?: (patch: Patch) => void; onPicture?: () => void; label?: string }) {
  const h = has(slide.layout);
  const list = points(slide);
  // Every size on the slide is a share of its width.
  const u = width / 100;
  const pad = 5 * u;
  const centred = slide.layout === "title";
  const title = { fontSize: (centred ? 8.5 : 6.5) * u, fontWeight: "800" as const, color: "#16324a", textAlign: centred || slide.layout === "picture" ? ("center" as const) : ("left" as const), padding: 0 };
  const sub = { fontSize: 5 * u, color: "#4d6274", textAlign: "center" as const, padding: 0 };
  const point = { fontSize: 4.6 * u, lineHeight: 6.4 * u, color: "#22303a", padding: 0 };
  const box = onEdit ? [sl.hold, { borderRadius: u, paddingHorizontal: 1.5 * u, paddingVertical: u }] : null;
  const picture = h.picture ? (
    <View style={[sl.pic, slide.layout === "picture" ? { height: 34 * u } : { flex: 1 }, !slide.picture && sl.picEmpty]}>
      {slide.picture ? <PictureArt picture={slide.picture} />
        : onPicture ? <Pressable onPress={() => { tap(); onPicture(); }} style={sl.picAdd} accessibilityRole="button" testID="slide-picture"><Text style={{ fontSize: 4 * u, color: slideInk.primary, fontWeight: "700", textAlign: "center" }}>Tap to add a picture</Text></Pressable>
          : <Text style={{ fontSize: 3.6 * u, color: slideInk.subtle }}>Picture</Text>}
    </View>
  ) : null;
  const titleBox = h.title ? (onEdit
    ? <TextInput style={[title, box]} value={slide.title} onChangeText={(v) => onEdit({ title: v })} placeholder="Tap to add title" placeholderTextColor="#9aa9b4" accessibilityLabel="Title" testID="slide-title" />
    : <Text style={title} numberOfLines={2}>{slide.title}</Text>) : null;
  const pointsBox = h.bullets ? (onEdit
    ? <TextInput style={[point, box, { flex: 1 }]} multiline textAlignVertical="top" value={slide.bullets} onChangeText={(v) => onEdit({ bullets: v })}
      placeholder={"Tap to add text\nEach line is one point"} placeholderTextColor="#9aa9b4" accessibilityLabel="Points, one to a line" testID="slide-points" />
    : <View style={{ flex: 1 }}>{list.map((b, i) => <Text key={i} style={point} numberOfLines={2}>{`• ${b}`}</Text>)}</View>) : null;
  return (
    <View style={[sl.slide, { width, height: width * 9 / 16, padding: pad, gap: 2.5 * u }, centred && { justifyContent: "center" }]} accessibilityLabel={label} accessible={label !== undefined}>
      {slide.layout === "picture" ? picture : null}
      {titleBox}
      {h.subtitle ? (onEdit
        ? <TextInput style={[sub, box]} value={slide.subtitle} onChangeText={(v) => onEdit({ subtitle: v })} placeholder="Tap to add subtitle" placeholderTextColor="#9aa9b4" accessibilityLabel="Subtitle" testID="slide-subtitle" />
        : <Text style={sub} numberOfLines={2}>{slide.subtitle}</Text>) : null}
      {slide.layout === "two" ? <View style={{ flex: 1, flexDirection: "row", gap: 3 * u }}><View style={{ flex: 1 }}>{pointsBox}</View>{picture}</View> : pointsBox}
    </View>
  );
}

const labelOf = (s: Slide, i: number) => `Slide ${i + 1}: ${has(s.layout).title && s.title.trim() ? s.title.trim() : "no title"}, ${layouts[s.layout].name}${s.transition !== "none" ? `, ${transitions[s.transition]} transition` : ""}`;
const layoutChoices = (Object.keys(layouts) as Layout[]).map((l) => [l, layouts[l].name] as const);

export function SlidesApp({ deck, onChange, locked }: { deck: Deck; onChange: (d: Deck) => void; locked?: boolean }) {
  const [said, setSaid] = useState("");
  const [dialog, setDialog] = useState<null | "new" | "layout" | "transition" | "picture">(null);
  // The width the program has, to draw the slide to: known once the phone has laid it out.
  const [width, setWidth] = useState(300);
  const st = useSt();
  const slide = deck.slides[deck.current] as Slide;
  const act = (next: Deck | string, says = "") => {
    if (locked) return;
    if (typeof next === "string") { setSaid(next); return; }
    setSaid(says);
    onChange(next);
  };

  if (deck.show !== null) return <Show deck={deck} onChange={onChange} />;
  return (
    <View style={st.app} accessibilityLabel="Presentation program" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="Slides">
        <Tool icon="plus" label="New slide" disabled={locked} onPress={() => setDialog("new")} testID="slides-new" />
        <Tool icon="copy" label="Duplicate" disabled={locked} onPress={() => act(duplicate(deck))} testID="slides-duplicate" />
        <Tool icon="trash" label="Delete" disabled={locked} onPress={() => act(deleteSlide(deck), `Slide ${deck.current + 1} deleted.`)} testID="slides-delete" />
        <Tool icon="left" label="Move earlier" disabled={locked || deck.current === 0} onPress={() => act(move(deck, -1))} testID="slides-earlier" />
        <Tool icon="right" label="Move later" disabled={locked || deck.current === deck.slides.length - 1} onPress={() => act(move(deck, 1))} testID="slides-later" />
      </ScrollView>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={st.tools} accessibilityRole="toolbar" accessibilityLabel="This slide">
        <Tool icon="grid" label={`Layout: ${layouts[slide.layout].name}`} disabled={locked} onPress={() => setDialog("layout")} testID="slides-layout" />
        <Tool icon="camera" label="Picture" disabled={locked} testID="slides-picture"
          // A layout with no place for a picture says so, before any picture is offered.
          onPress={() => { const r = insertPicture(deck, slide.picture ?? "school"); if (typeof r === "string") setSaid(r); else { setSaid(""); setDialog("picture"); } }} />
        <Tool icon="sparkles" label={`Transition: ${transitions[slide.transition]}`} disabled={locked} onPress={() => setDialog("transition")} testID="slides-transition" />
        <Tool icon="check" label="Apply to all" disabled={locked} onPress={() => act(transitionAll(deck, slide.transition), `Every slide now has: ${transitions[slide.transition]}.`)} testID="slides-apply-all" />
      </ScrollView>
      <View style={st.viewRow}>
        <View style={{ flex: 1 }}><Segmented value={deck.view} onChange={(v) => onChange(setView(deck, v))} options={[["normal", "Normal"], ["sorter", "Slide sorter"]]} /></View>
        <Button small kind="primary" icon="play" label="Slide show" disabled={locked} onPress={() => act(startShow(deck, "start"))} testID="slides-show" />
      </View>
      {deck.view === "sorter" ? (
        <View style={st.sorter} accessibilityLabel="Slide sorter">
          {deck.slides.map((s, i) => (
            <Pressable key={s.id} onPress={() => { tap(); onChange(select(deck, i)); }} style={[st.thumb, i === deck.current && st.thumbOn]} testID={`sorter-${i + 1}`}
              accessibilityRole="button" accessibilityState={{ selected: i === deck.current }} accessibilityLabel={labelOf(s, i)}>
              <SlideView slide={s} width={(width - 10) / 2 - 10} />
              <Text style={st.n}>{i + 1}{s.transition !== "none" ? `  ${transitions[s.transition]}` : ""}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.strip} accessibilityLabel="Slides">
            {deck.slides.map((s, i) => (
              <Pressable key={s.id} onPress={() => { tap(); onChange(select(deck, i)); }} style={[st.thumb, i === deck.current && st.thumbOn]} testID={`strip-${i + 1}`}
                accessibilityRole="button" accessibilityState={{ selected: i === deck.current }} accessibilityLabel={labelOf(s, i)}>
                <SlideView slide={s} width={84} />
                <Text style={st.n}>{i + 1}</Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={sl.stage} accessibilityLabel={`Slide ${deck.current + 1} of ${deck.slides.length}`}>
            <SlideView key={slide.id} slide={slide} width={width - 2} onEdit={locked ? undefined : (patch) => act(change(deck, patch))} onPicture={locked ? undefined : () => setDialog("picture")} />
          </View>
          {slide.layout === "blank" ? <Text style={st.said}>A blank slide has no placeholders. Choose another layout to add a title or text.</Text> : null}
        </>
      )}
      <Text style={st.status} testID="slides-status">{`Slide ${deck.current + 1} of ${deck.slides.length} · ${layouts[slide.layout].name} · Transition: ${transitions[slide.transition]}`}</Text>
      {said ? <Text style={st.said} accessibilityLiveRegion="polite" testID="slides-said">{said}</Text> : null}
      {dialog === "new" ? (
        <LabDialog title="New slide" description={`It goes in after slide ${deck.current + 1}. Choose its layout.`} confirmLabel="Close" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)}>
          <DialogChoice label="Layout" value={"" as Layout} options={layoutChoices} testID="new"
            onChange={(l) => { act(addSlide(deck, l), `A new ${layouts[l].name} slide, after slide ${deck.current + 1}.`); setDialog(null); }} />
        </LabDialog>
      ) : null}
      {dialog === "layout" ? (
        <LabDialog title="Layout" description="What placeholders this slide has. Text already typed stays." confirmLabel="Close" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)}>
          <DialogChoice label="Layout" value={slide.layout} options={layoutChoices} testID="layout"
            onChange={(l) => { act(change(deck, { layout: l }), `${layouts[l].name}: ${layouts[l].holds}.`); setDialog(null); }} />
        </LabDialog>
      ) : null}
      {dialog === "transition" ? (
        <LabDialog title="Transition" description="The effect with which this slide comes on in the show." confirmLabel="Close" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)}>
          <DialogChoice label="Transition" value={slide.transition} options={(Object.keys(transitions) as Transition[]).map((x) => [x, transitions[x]] as const)} testID="transition"
            onChange={(x) => { act(change(deck, { transition: x }), `Slide ${deck.current + 1} comes on with: ${transitions[x]}.`); setDialog(null); }} />
        </LabDialog>
      ) : null}
      {dialog === "picture" ? (
        <LabDialog title="Insert a picture" description="The pictures in the Pictures folder." confirmLabel="Close" onCancel={() => setDialog(null)} onConfirm={() => setDialog(null)}>
          <View style={st.gallery} accessibilityLabel="Pictures">
            {(Object.keys(pictures) as Picture[]).map((p) => (
              <Pressable key={p} onPress={() => { tap(); act(insertPicture(deck, p), `${pictures[p]} is in the picture placeholder.`); setDialog(null); }} testID={`picture-${p}`}
                style={[st.galleryItem, slide.picture === p && st.thumbOn]} accessibilityRole="button" accessibilityState={{ selected: slide.picture === p }} accessibilityLabel={pictures[p]}>
                <View style={{ width: 136, height: 85 }}><PictureArt picture={p} /></View>
                <Text style={st.galleryName} numberOfLines={1}>{pictures[p]}</Text>
              </Pressable>
            ))}
          </View>
        </LabDialog>
      ) : null}
    </View>
  );
}

function Tool({ icon, label, onPress, disabled, testID }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; testID: string }) {
  const st = useSt();
  const colors = useColors();
  return (
    <Pressable disabled={disabled} onPress={() => { tap(); onPress(); }} testID={testID} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [st.tool, disabled && { opacity: 0.5 }, pressed && { backgroundColor: colors.primarySoft }]}>
      <Icon name={icon} size={17} color={colors.text} />
      <Text style={st.toolText}>{label}</Text>
    </Pressable>
  );
}

// A slide coming on with its transition: fading in, pushed in from the
// right, or wiped in from the left edge.
function Entering({ slide, width }: { slide: Slide; width: number }) {
  const [on] = useState(() => new Animated.Value(slide.transition === "none" ? 1 : 0));
  useEffect(() => {
    // Width cannot be animated on the phone's own thread, so a wipe runs in JavaScript; the others natively.
    if (slide.transition !== "none") Animated.timing(on, { toValue: 1, duration: 550, useNativeDriver: slide.transition !== "wipe" }).start();
  }, [on, slide.transition]);
  if (slide.transition === "wipe") {
    return <Animated.View style={{ overflow: "hidden", width: on.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }}><SlideView slide={slide} width={width} /></Animated.View>;
  }
  const style = slide.transition === "push" ? { transform: [{ translateX: on.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] } : { opacity: on };
  return <Animated.View style={style}><SlideView slide={slide} width={width} /></Animated.View>;
}

// The slide show: one slide filling the screen of the program; a tap for the next.
function Show({ deck, onChange }: { deck: Deck; onChange: (d: Deck) => void }) {
  const at = deck.show as number;
  const slide = deck.slides[at];
  const [width, setWidth] = useState(300);
  const st = useSt();
  return (
    <View style={st.app} accessibilityLabel="Slide show" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Pressable onPress={() => { tap(); onChange(advance(deck)); }} style={[sl.screen, { height: width * 9 / 16 }]} testID="show-screen"
        accessibilityRole="button" accessibilityLabel={slide ? `Showing slide ${at + 1} of ${deck.slides.length}` : "End of slide show"} accessibilityHint="Tap for the next slide">
        {slide ? <Entering key={slide.id} slide={slide} width={width} /> : <Text style={sl.end}>End of slide show. Tap to exit.</Text>}
      </Pressable>
      <Text style={st.status} accessibilityLiveRegion="polite" testID="show-status">
        {slide ? `Slide ${at + 1} of ${deck.slides.length}${slide.transition !== "none" ? `, with ${transitions[slide.transition]}` : ""}. Tap the slide for the next, as a click does.` : "The show has reached its end."}
      </Text>
      <View style={st.controls}>
        <Button small icon="left" label="Back" disabled={at === 0} onPress={() => onChange(back(deck))} testID="show-back" />
        <Button small kind="primary" icon="right" label={slide ? "Next" : "Leave the show"} onPress={() => onChange(advance(deck))} testID="show-next" />
        <Button small icon="x" label="End show" onPress={() => onChange(endShow(deck))} testID="show-end" />
      </View>
    </View>
  );
}

// The program's ribbon, its strip of slides and what it says are the
// phone's own controls round the slides, and follow the theme.
const useSt = makeStyles((colors) => ({
  app: { gap: 8 },
  tools: { gap: 6, paddingVertical: 2 },
  tool: { flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card },
  toolText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  viewRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  strip: { gap: 8, paddingVertical: 2 },
  thumb: { padding: 3, borderRadius: 8, borderWidth: 2, borderColor: "transparent", gap: 2, alignItems: "center" },
  thumbOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  n: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  sorter: { flexDirection: "row", flexWrap: "wrap", gap: 4 },
  status: { color: colors.subtle, fontSize: 13, lineHeight: 18 },
  said: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  gallery: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  galleryItem: { padding: 4, borderRadius: 8, borderWidth: 2, borderColor: "transparent", gap: 4 },
  galleryName: { color: colors.text, fontSize: 12.5, width: 136 },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
}));

// The slides themselves are the learner's work in the pretend presentation
// program: white slides with the deck's own dark text, on the program's grey
// stage, in both schemes; the show is a black screen, as a projector shows it.
const slideInk = palettes.light;
const sl = StyleSheet.create({
  stage: { borderWidth: 1, borderColor: slideInk.borderStrong, borderRadius: 6, overflow: "hidden", backgroundColor: "#dfe5e9" },
  // The hairline keeps a white slide apart from the white panel it lies on.
  slide: { backgroundColor: "#ffffff", overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "#b7c2ca" },
  // A placeholder that can be typed in: a dotted box, as on the desktop program.
  hold: { borderWidth: 1, borderStyle: "dashed", borderColor: "#aab8c2" },
  pic: { borderRadius: 3, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  picEmpty: { borderWidth: 1, borderStyle: "dashed", borderColor: "#aab8c2", backgroundColor: "#f3f6f8" },
  picAdd: { flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center", padding: 4 },
  screen: { backgroundColor: "#000", borderRadius: 6, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  end: { color: "#fff", fontSize: 15 },
});
