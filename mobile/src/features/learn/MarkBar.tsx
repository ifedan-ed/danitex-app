// Making and changing a highlight in a library chapter on the phone
// (features/learn/marking.ts says how words are selected).
//
// MarkBar sits above the listening bar while a highlight is being made:
// the words selected, the four colours (a tap on one makes the highlight)
// and the way out. HighlightSheet is one highlight, tapped in the text:
// its colour, its note, taking it off.
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Modal } from "@/components/Modal";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/Icon";
import { useText } from "@/components/ui";
import { useSidePadding } from "@/lib/page";
import { gutter, makeStyles, palettes, useColors, useScheme } from "@/lib/theme";
import { HighlightItem } from "./HighlightList";
import { COLOURS, colourName, edge, swatches, type Colour, type Highlight } from "./highlights";

export function MarkBar({ quote, busy, lifted, onColour, onCancel }: {
  /** The words selected, or null while the reader has yet to choose any. */
  quote: string | null;
  busy: boolean;
  /** Whether another bar sits below it, taking the screen's bottom inset. */
  lifted: boolean;
  onColour: (c: Colour) => void;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const st = useSt();
  const text = useText();
  const swatch = swatches[useScheme()];
  return (
    <View style={[st.bar, { paddingBottom: lifted ? 10 : Math.max(insets.bottom, 10) }]} testID="mark-bar">
      <View style={{ flex: 1, gap: 6 }}>
        {quote ? <Text style={st.quote} numberOfLines={2} testID="mark-bar-quote">{quote.replace(/\n/g, " ")}</Text> : null}
        <Text style={text.small}>
          {quote ? "Tap a word to move where it starts or ends, then choose a colour." : "Tap a sentence to highlight it."}
        </Text>
        {quote ? (
          <View style={st.dots}>
            {COLOURS.map((c) => (
              <Pressable key={c} onPress={() => onColour(c)} disabled={busy} hitSlop={6}
                style={[st.dot, { backgroundColor: swatch[c], borderColor: edge[c] }]}
                accessibilityRole="button" accessibilityLabel={`Highlight ${colourName[c].toLowerCase()}`} />
            ))}
          </View>
        ) : null}
      </View>
      <Pressable onPress={onCancel} hitSlop={8} style={st.close} accessibilityRole="button" accessibilityLabel="Stop highlighting">
        <Icon name="x" size={20} color={colors.muted} />
      </Pressable>
    </View>
  );
}

export function HighlightSheet({ mark, slug, onClose }: { mark: Highlight | null; slug: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const sides = useSidePadding(gutter);
  const colors = useColors();
  const st = useSt();
  const text = useText();
  return (
    <Modal visible={!!mark} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={st.shade} onPress={onClose} accessibilityLabel="Close" />
      <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 16) }, sides]} testID="highlight-sheet">
        <View style={st.sheetHead}>
          <Text style={[text.h2, { fontSize: 17, flex: 1 }]}>Your highlight</Text>
          <Pressable onPress={onClose} hitSlop={8} style={st.close} accessibilityRole="button" accessibilityLabel="Close">
            <Icon name="x" size={20} color={colors.muted} />
          </Pressable>
        </View>
        {mark ? <HighlightItem m={mark} slug={slug} /> : null}
      </View>
    </Modal>
  );
}

const useSt = makeStyles((colors) => ({
  bar: { flexDirection: "row", alignItems: "flex-start", gap: 10, backgroundColor: colors.card, borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border, paddingHorizontal: gutter, paddingTop: 10 },
  quote: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  dots: { flexDirection: "row", gap: 14, paddingTop: 2 },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: colors.well },
  // The light value is the one this sheet always had; dark takes the theme's
  // deeper scrim so the page behind still steps back.
  shade: { flex: 1, backgroundColor: colors === palettes.light ? "rgba(0,0,0,0.35)" : colors.scrim },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingHorizontal: gutter, paddingTop: 14, gap: 12 },
  sheetHead: { flexDirection: "row", alignItems: "center" },
}));
