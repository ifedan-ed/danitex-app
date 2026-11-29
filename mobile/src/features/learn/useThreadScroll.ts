// How a conversation with the tutor scrolls in the Prep and School apps, the
// same as on the website (web/src/tutor/chatScroll.ts) and as ChatGPT does
// it (the owner, 2026-11-28: "of course it should be like ChatGPT"):
//
//  - When the learner asks, their question is brought to the top of the
//    thread, with the start of the answer under it.
//  - While the answer is written the thread does not move: the words grow
//    downwards and the learner reads down at their own pace. The old screen
//    called scrollToEnd on every streamed word, which dragged the start of a
//    long answer away while it was being read.
//  - Opening a conversation lands on its latest exchange: the last question
//    at the top, or the very end if that exchange is shorter than the screen.
//
// A question can only be scrolled to the top if there is room below it, so
// the thread ends in a spacer that tops it up to one screen below the
// question; it shrinks as the answer grows, so the content's height, and so
// the scroll position, stay put. The arithmetic is shared with the website
// (web/src/tutor/scrollMaths.ts).
//
// A ScrollView reports sizes only through onLayout and onContentSizeChange,
// in no fixed order, so every report goes through `settle`, which acts once
// what it needs is known: the pin waits for the spacer to make its target
// reachable (scrolling earlier would be cut short at the old end), and the
// landing waits for the last question's position and the content's height.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { LayoutChangeEvent, ScrollView } from "react-native";

import { landingFor, PIN_GAP, spacerFor } from "../../../../web/src/tutor/scrollMaths";

export function useThreadScroll(scroll: RefObject<ScrollView | null>, ready: boolean) {
  const view = useRef(0); // the thread's visible height
  const content = useRef(0); // the content's height, spacer included
  const question = useRef<number | null>(null); // the latest question's y
  const [spacer, setSpacer] = useState(0);
  // The spacer's height as drawn: the content's height reported up to the
  // next draw still holds this one, not one just asked for, so the height
  // without the spacer is worked out from this.
  const drawn = useRef(0);
  // A question was asked here: the spacer is kept, also after the answer is
  // in, or the thread would drop to the end of a short answer as it finished.
  const pinned = useRef(false);
  const pinPending = useRef(false);
  const landed = useRef(false);
  const readyRef = useRef(ready);

  const settle = useCallback(() => {
    const q = question.current;
    if (q === null || view.current <= 0) return;
    const target = Math.max(0, q - PIN_GAP);
    if (pinned.current) {
      const next = spacerFor(target, view.current, content.current - drawn.current);
      if (next !== drawn.current) {
        // The content's height is reported again once this is drawn, and
        // settle runs again then.
        setSpacer(next);
        return;
      }
    }
    if (pinPending.current) {
      if (content.current + 1 < target + view.current) return; // not reachable yet
      pinPending.current = false;
      landed.current = true;
      scroll.current?.scrollTo({ y: target, animated: true });
    } else if (!landed.current && readyRef.current && content.current > 0) {
      landed.current = true;
      scroll.current?.scrollTo({ y: landingFor(target, content.current - view.current), animated: false });
    }
  }, [scroll]);

  // Kept in step after each draw, before React Native reports the sizes
  // that draw produced.
  useLayoutEffect(() => { drawn.current = spacer; }, [spacer]);
  // The saved thread in: the landing may now be done with what is known.
  useEffect(() => {
    readyRef.current = ready;
    if (ready) settle();
  }, [ready, settle]);

  return {
    spacer,
    /** Called as a question is sent; the thread moves once it is drawn. */
    pin: useCallback(() => {
      pinned.current = true;
      pinPending.current = true;
    }, []),
    /** The ScrollView's own onLayout: its visible height. */
    onLayout: useCallback((e: LayoutChangeEvent) => { view.current = e.nativeEvent.layout.height; settle(); }, [settle]),
    /** The ScrollView's onContentSizeChange. */
    onContentSizeChange: useCallback((_w: number, h: number) => { content.current = h; settle(); }, [settle]),
    /** onLayout of the latest question's bubble, saved or being answered. */
    onQuestionLayout: useCallback((e: LayoutChangeEvent) => { question.current = e.nativeEvent.layout.y; settle(); }, [settle]),
  };
}
