// Exploring a figure (web/src/atlas/AtlasSystemPage.tsx Explore): its
// layers switched on and off, the flows moving at a chosen speed or held,
// numbered pins on the drawing and the same numbers in the list under it,
// and the part chosen with what it is and does. On a phone the names are
// never written beside the drawing (there is no room), so the list is the
// legend. Larger draws the figure twice as wide, to be panned, for the
// small parts of a crowded drawing.
import { useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Icon } from "@/components/Icon";
import { Chip, Segmented, useText } from "@/components/ui";
import { gutter, makeStyles, useColors } from "@/lib/theme";
import { AtlasFigure } from "./AtlasFigure";
import { flowSpeeds, looks, partsShown, type FlowSpeed } from "./draw";
import { useAtlasLook } from "./look";
import { cardsByPart, type CardAt } from "./guide";
import { Guide } from "./Guide";
import { useStill } from "./hooks";
import type { AtlasFigure as Figure, AtlasSystem } from "./types";

export function Explore({ system, figure, width, selected, onSelected, onShowPart, scrollTo }: {
  system: AtlasSystem;
  figure: Figure;
  width: number;
  // The part chosen. It lives with the screen, because a card of the guide
  // chooses a part on any of the system's figures.
  selected: string | null;
  onSelected: (part: string | null) => void;
  onShowPart: (part: string) => void;
  // Scroll the screen to a height in this view: the drawing when a card
  // shows a part, the guide when a part asks for its card.
  scrollTo: (y: number) => void;
}) {
  const still = useStill();
  const look = useAtlasLook();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const [speed, setSpeed] = useState<FlowSpeed>("normal");
  const [paused, setPaused] = useState(false);
  const [larger, setLarger] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [focus, setFocus] = useState<(CardAt & { n: number }) | null>(null);
  const about = useMemo(() => cardsByPart(system), [system]);
  const shown = partsShown(figure, hidden);
  const part = shown.find((p) => p.id === selected);
  // A part chosen from the guide is shown even if its layer was off;
  // switching a layer off drops the choice of a part in it.
  const chosenLayer = figure.parts.find((p) => p.id === selected)?.layer;
  // Followed while rendering (React's way to follow a prop), not in an
  // effect that would draw the screen twice.
  const [layerSeen, setLayerSeen] = useState(chosenLayer);
  if (chosenLayer !== layerSeen) {
    setLayerSeen(chosenLayer);
    if (chosenLayer && hidden.has(chosenLayer)) {
      const next = new Set(hidden); next.delete(chosenLayer); setHidden(next);
    }
  }
  const toggle = (layer: string) => {
    if (!hidden.has(layer) && chosenLayer === layer) onSelected(null);
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(layer)) next.delete(layer); else next.add(layer);
      return next;
    });
  };
  const select = (id: string) => onSelected(selected === id ? null : id);
  // Where this view, its drawing and its guide stand, as laid out.
  const at = useRef({ view: 0, stage: 0, guide: 0 });
  const step = (by: number) => {
    const i = part ? shown.indexOf(part) : -1;
    const next = shown[(i + by + shown.length) % shown.length];
    if (next) onSelected(next.id);
  };
  // The flow's controls are offered while there is a flow to watch.
  const flowing = figure.flows.some((f) => !hidden.has(f.layer));
  const stageWidth = width - gutter * 2;
  const drawn = (
    <AtlasFigure figure={figure} hidden={hidden} marks="pins" selected={part?.id ?? null} onSelect={select}
      speed={speed} paused={paused} still={still} width={larger ? stageWidth * 2 - 16 : stageWidth - 16} />
  );

  return (
    <View style={{ gap: 12 }} onLayout={(e) => { at.current.view = e.nativeEvent.layout.y; }}>
      <View>
        <Text style={[st.label, st.pad]}>Layers</Text>
        {/* One row that scrolls, so the drawing is not pushed below the fold. */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[st.chips, st.pad]}>
          {figure.layers.map((l) => (
            <Chip key={l.id} label={l.name} icon={hidden.has(l.id) ? undefined : "eye"} on={!hidden.has(l.id)} onPress={() => toggle(l.id)} testID={`layer-${l.id}`} />
          ))}
        </ScrollView>
      </View>
      <View style={[st.pad, st.tools]}>
        {flowing ? (still ? (
          <Text style={[text.small, { flex: 1 }]}>The flow stands still: this phone asks for less motion.</Text>
        ) : (
          <>
            <Pressable onPress={() => setPaused(!paused)} style={st.round} accessibilityRole="button" accessibilityLabel={paused ? "Play the flow" : "Pause the flow"}>
              <Icon name={paused ? "play" : "pause"} size={18} color={colors.text} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Segmented value={speed} onChange={setSpeed} options={flowSpeeds.map((s) => [s.id, s.name] as [FlowSpeed, string])} />
            </View>
          </>
        )) : <View style={{ flex: 1 }} />}
        <Pressable onPress={() => setLarger(!larger)} style={st.round} accessibilityRole="button" accessibilityLabel={larger ? "Smaller drawing" : "Larger drawing"} testID="atlas-zoom">
          <Icon name={larger ? "x" : "search"} size={18} color={colors.text} />
        </Pressable>
      </View>
      {/* The drawing stands on its atlas theme's own stage (draw.ts), which
          the learner chose: it does not follow the phone's scheme. */}
      <View style={[st.stage, { backgroundColor: look.stage.bg, borderColor: look.stage.border }, { marginHorizontal: gutter }]} onLayout={(e) => { at.current.stage = e.nativeEvent.layout.y; }}>
        {larger ? (
          <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ padding: 8 }}>{drawn}</ScrollView>
        ) : <View style={{ padding: 8 }}>{drawn}</View>}
      </View>
      <Text style={[text.small, st.pad, { lineHeight: 19 }]}>{figure.caption}</Text>

      <View style={[st.panel, { marginHorizontal: gutter }]} accessibilityLiveRegion="polite">
        <View style={st.panelHead}>
          <Text style={st.panelTitle}>The part</Text>
          {shown.length > 0 ? (
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable onPress={() => step(-1)} style={st.round} accessibilityRole="button" accessibilityLabel="Previous part"><Icon name="left" size={18} color={colors.text} /></Pressable>
              <Pressable onPress={() => step(1)} style={st.round} accessibilityRole="button" accessibilityLabel="Next part"><Icon name="right" size={18} color={colors.text} /></Pressable>
            </View>
          ) : null}
        </View>
        {part ? (
          <View style={{ gap: 6 }} testID="atlas-part">
            <Text style={st.partN}>{String(figure.parts.indexOf(part) + 1)}</Text>
            <Text style={st.partName}>{part.name}</Text>
            <Text style={st.body}>{part.note}</Text>
            {(about.get(part.id) ?? []).length ? (
              // Back the other way: the guide's cards that explain this part.
              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={st.label}>Read about it</Text>
                {(about.get(part.id) ?? []).slice(0, 3).map((c) => (
                  <Pressable key={`${c.section}-${c.card}`} onPress={() => { setFocus((was) => ({ ...c, n: (was?.n ?? 0) + 1 })); scrollTo(at.current.view + at.current.guide); }} style={st.about} accessibilityRole="button">
                    <Icon name="book" size={15} color={colors.primary} />
                    <Text style={st.aboutText}>{c.title}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        ) : (
          <Text style={text.muted}>Tap a numbered part on the drawing, or one in the list, to read what it is and what it does.</Text>
        )}
      </View>

      <View style={[st.panel, { marginHorizontal: gutter, paddingVertical: 6 }]}>
        <View style={[st.panelHead, { paddingTop: 8 }]}>
          <Text style={st.panelTitle}>Parts</Text>
          <Text style={text.small}>{String(shown.length)}</Text>
        </View>
        {figure.parts.map((p, i) => hidden.has(p.layer) ? null : (
          <Pressable key={p.id} onPress={() => select(p.id)} style={[st.partRow, p.id === part?.id && st.partRowOn]}
            accessibilityRole="button" accessibilityState={{ selected: p.id === part?.id }}>
            <View style={[st.num, p.id === part?.id && { backgroundColor: paper.accent, borderColor: paper.onAccent }]}>
              <Text style={st.numText}>{String(i + 1)}</Text>
            </View>
            <Text style={st.partRowName}>{p.name}</Text>
          </Pressable>
        ))}
      </View>

      <View onLayout={(e) => { at.current.guide = e.nativeEvent.layout.y; }}>
        <Guide system={system} focus={focus} onShowPart={(p) => { onShowPart(p); scrollTo(at.current.view + at.current.stage - 8); }} />
      </View>
      <View style={[st.pad, { marginTop: 8 }]}>
        <Text style={text.small}>
          {system.credits.length === 0 ? "Every drawing here was drawn for danitex." :
            `Pictures: ${system.credits.map((c) => `${c.title} by ${c.author}, ${c.licence}${c.changes ? ` (${c.changes})` : ""}`).join("; ")}.`}
        </Text>
      </View>
    </View>
  );
}

// The list of parts sits on the app's card, not on the stage, so its
// numbers keep the paper colours whatever the theme, and whatever the
// phone's scheme: a light disc with dark ink reads on the dark card too.
const paper = looks.textbook.stage;

const useSt = makeStyles((colors) => ({
  pad: { paddingHorizontal: gutter },
  label: { color: colors.subtle, fontSize: 12.5, fontWeight: "800", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  chips: { flexDirection: "row", gap: 8 },
  tools: { flexDirection: "row", alignItems: "center", gap: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  stage: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  panel: { backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 8 },
  panelHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 30 },
  panelTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  partN: { color: colors.goldInk, fontSize: 13, fontWeight: "800" },
  partName: { color: colors.text, fontSize: 20, fontWeight: "800" },
  body: { color: colors.text, fontSize: 15.5, lineHeight: 23 },
  partRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 10, minHeight: 44 },
  partRowOn: { backgroundColor: colors.goldSoft },
  num: { width: 28, height: 28, borderRadius: 14, borderWidth: 1.5, borderColor: paper.ink, alignItems: "center", justifyContent: "center", backgroundColor: paper.halo },
  numText: { color: paper.ink, fontWeight: "800", fontSize: 13 },
  partRowName: { color: colors.text, fontSize: 15.5, flex: 1 },
  about: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.well },
  aboutText: { flex: 1, color: colors.primary, fontSize: 14.5, fontWeight: "700" },
}));
