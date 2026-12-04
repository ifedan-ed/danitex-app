// The parts of "Ask the tutor about this" that screens draw (AskTutor.tsx
// has the sheet): how to open the tutor and the "Ask about this" button.
// Apart from the sheet so a question view does not load the conversation,
// its camera and its recorder until the provider over the app does.
//
// A long press on a paragraph used to ask about it; since 2026-12-04 a long
// press selects words (components/ReadingText.tsx: the owner "can't copy
// well"), and the two can't share one gesture, so the button is the way in,
// under an explanation and under a lesson.
import { createContext, useContext } from "react";

import { Button } from "@/components/ui";
import type { About } from "./ask";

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
