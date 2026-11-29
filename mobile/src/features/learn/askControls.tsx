// The parts of "Ask the tutor about this" that screens draw (AskTutor.tsx
// has the sheet): how to open the tutor, the "Ask about this" button and
// text whose paragraphs ask about themselves on a long press. Apart from
// the sheet so a question view does not load the conversation, its camera
// and its recorder until the provider over the app does.
import { createContext, useContext, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { MathText } from "@/components/MathText";
import { Button } from "@/components/ui";
import { useColors } from "@/lib/theme";
import { paragraphs, tidyQuote, type About } from "./ask";

export type Open = (about: About) => void;
export const AskCtx = createContext<Open | null>(null);

/** How to open the tutor about something, or null where it is not offered. */
export function useAskTutor(): Open | null {
  return useContext(AskCtx);
}

/** The small button under an explanation. */
export function AskButton({ about }: { about: About }) {
  const ask = useAskTutor();
  if (!ask) return null;
  return <Button small icon="sparkles" label="Ask about this" onPress={() => ask(about)} style={{ alignSelf: "flex-start" }} testID="ask-tutor" />;
}

/** A text whose paragraphs each ask the tutor about themselves on a long
 * press, with a light tick and a tint under the finger; drawn as plain
 * MathText where the tutor is not offered, so nothing changes there. */
export function AskableText({ text, about, style, gap = 8, breaks }: { text: string; about: Omit<About, "quote">; style?: Parameters<typeof MathText>[0]["style"]; gap?: number;
  /** As MathText's: false for a lesson's paragraphs. */
  breaks?: boolean }) {
  const ask = useAskTutor();
  const colors = useColors();
  const parts = useMemo(() => (ask ? paragraphs(text) : []), [ask, text]);
  if (!ask) return <MathText text={text} style={style} gap={gap} breaks={breaks} />;
  return (
    <View style={{ gap }}>
      {parts.map((p, i) => (
        <Pressable key={i} onLongPress={() => ask({ ...about, quote: tidyQuote(p) })} delayLongPress={350}
          style={({ pressed }) => [st.para, pressed && { backgroundColor: colors.well }]}
          accessibilityHint="Long press to ask the tutor about this" testID="askable">
          <MathText text={p} style={style} gap={gap} breaks={breaks} />
        </Pressable>
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  para: { borderRadius: 8, marginHorizontal: -4, paddingHorizontal: 4 },
});
