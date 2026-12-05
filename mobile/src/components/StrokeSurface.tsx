// A surface a finger draws on inside a scrolling page (the construction
// sheet, the drawing pad), which must never lose the stroke to the page.
//
// On an iPhone the touch goes through the responder system, as everywhere
// else in the app, and the page's own scrolling is held for the stroke
// (ScrollHold.tsx). On Android that is not enough: the page's native
// ScrollView decides to take a touch in onInterceptTouchEvent, on the
// native side, as soon as the finger has moved past its touch slop, before
// any JavaScript (a grant that blocks the native responder, a hold on the
// scroll view) has run. A stroke that moved straight up or down at once
// scrolled the page (an Android phone and EAS's emulator, 2026-11-22). So
// on Android the stroke is a gesture handler's pan, recognised natively at
// the root of the app (GestureHandlerRootView in app/_layout.tsx), which
// takes the touch from the scroll view the moment it begins: the scroll
// view never sees the move. react-native-gesture-handler is already in the
// app's native build (expo-router depends on it), so this needs no new
// store build.
//
// Either way the caller is handed the same events, shaped as the
// responder system's, so its drawing code is the same on every platform.
import { useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Platform, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

/** What a pan reports, as the responder system would have said it. */
export function asResponderEvent(e: { x: number; y: number; absoluteX: number; absoluteY: number; numberOfPointers?: number }): GestureResponderEvent {
  const touch = { locationX: e.x, locationY: e.y, pageX: e.absoluteX, pageY: e.absoluteY };
  return { nativeEvent: { ...touch, touches: Array.from({ length: e.numberOfPointers ?? 1 }, () => touch) } } as unknown as GestureResponderEvent;
}

type StrokeHandlers = { onStart: (e: GestureResponderEvent) => void; onMove: (e: GestureResponderEvent) => void; onEnd: () => void };

/** The surface's handlers as of the last committed render, kept for the
 * pan's callbacks (StrokeSurface). */
class Handlers {
  constructor(private current: StrokeHandlers) {}
  get(): StrokeHandlers { return this.current; }
  set(next: StrokeHandlers) { this.current = next; }
}

export function StrokeSurface({ onStart, onMove, onEnd, style, testID, pointerEvents, children }: {
  onStart: (e: GestureResponderEvent) => void;
  onMove: (e: GestureResponderEvent) => void;
  onEnd: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  pointerEvents?: "auto" | "none";
  children?: ReactNode;
}) {
  // The latest handlers, read when the pan reports: the pan itself is made
  // once, not again on every render of a stroke. They are handed over once
  // each render is committed (a layout effect, before the next touch can be
  // reported), never during the render: a render React set aside would
  // otherwise have left its handlers behind. A Handlers box rather than a
  // ref: the pan's callbacks are given to the gesture while it is built
  // during the render, and a ref read inside them looks to React's rules
  // like a ref read while drawing, though they only run on a touch.
  const [latest] = useState(() => new Handlers({ onStart, onMove, onEnd }));
  useLayoutEffect(() => { latest.set({ onStart, onMove, onEnd }); });
  // From the first touch (no distance to travel before it is the pan's),
  // one finger, on the JavaScript thread where the drawing code is.
  const pan = useMemo(() => Gesture.Pan().minDistance(0).maxPointers(1).shouldCancelWhenOutside(false).runOnJS(true)
    .onBegin((e) => latest.get().onStart(asResponderEvent(e)))
    .onUpdate((e) => latest.get().onMove(asResponderEvent(e)))
    .onFinalize(() => latest.get().onEnd())
    .withTestId(testID ? `${testID}-pan` : "stroke-pan"), [latest, testID]);
  if (Platform.OS === "android") {
    return (
      <GestureDetector gesture={pan}>
        <View style={style} testID={testID} pointerEvents={pointerEvents} collapsable={false}>{children}</View>
      </GestureDetector>
    );
  }
  return (
    <View style={style} testID={testID} pointerEvents={pointerEvents}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onStartShouldSetResponderCapture={() => true} onMoveShouldSetResponderCapture={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => { onStart(e); return true; /* block any native responder */ }}
      onResponderMove={onMove} onResponderRelease={onEnd} onResponderTerminate={onEnd}>
      {children}
    </View>
  );
}
