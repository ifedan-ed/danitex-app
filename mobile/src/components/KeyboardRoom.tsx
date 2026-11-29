// Room for the keyboard. Android draws the app under the keyboard (edge to
// edge), so the app makes the room itself on both platforms: a screen's body,
// and a bar beneath it, give way as the keyboard opens, and the field being
// typed in is scrolled into view.
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  Keyboard, LayoutAnimation, Platform, TextInput, View,
  type KeyboardEvent, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type StyleProp, type ViewStyle,
} from "react-native";

/** What it holds shrinks to the space above the keyboard.
 *
 * Not React Native's KeyboardAvoidingView: that one measures itself within
 * its parent, not on the screen, so inside a tab's stack (the tutor, under
 * a header and over the tab bar) it worked out no overlap and the keyboard
 * covered the question box and Send on an iPhone (found recording the App
 * Review video, 2026-11-13). Here the room is measured on the screen: how
 * far this view's bottom edge reaches below the keyboard's top edge. */
export function KeyboardRoom({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const box = useRef<View>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    // iOS says before it moves (so the page moves with it); Android only after.
    const show = Keyboard.addListener(ios ? "keyboardWillChangeFrame" : "keyboardDidShow", (e: KeyboardEvent) => {
      const top = e.endCoordinates.screenY;
      box.current?.measureInWindow((_x, y, _w, h) => {
        const overlap = Math.max(0, Math.round(y + h - top));
        if (ios && e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
        setRoom(overlap);
      });
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (e: KeyboardEvent) => {
      if (ios && e.duration) LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
      setRoom(0);
    });
    return () => { show.remove(); hide.remove(); };
    // The padding is inside the view, so its bottom edge stays where it is
    // while the keyboard is up: a frame change (the emoji row) measures right.
  }, []);
  return <View ref={box} style={[{ flex: 1, paddingBottom: room }, style]}>{children}</View>;
}

// Space kept between the field and the keyboard.
const CLEAR = 24;

/** Props for a ScrollView in a KeyboardRoom: when it shrinks for the
 * keyboard, the field being typed in is scrolled up into what is left.
 * `below` keeps that much more under the field in view too: on a form whose
 * button sits right under its one field (signing in), the keyboard would
 * otherwise cover the button the person is about to press. */
export function useFieldInView(scroll: RefObject<ScrollView | null>, opts: { below?: number } = {}) {
  return useFieldReveal(scroll, opts).props;
}

/** useFieldInView's props, and its `reveal` for a screen that moves focus
 * itself while the keyboard stays up (the mark sheet's Next goes to the
 * next row's box: no keyboard event follows, so nothing else scrolls). */
export function useFieldReveal(scroll: RefObject<ScrollView | null>, { below = 0 }: { below?: number } = {}) {
  const content = useRef<View>(null);
  const at = useRef({ offset: 0, height: 0 });
  const reveal = useCallback(() => {
    // A browser scrolls the focused field into view itself, and
    // react-native-web has no currentlyFocusedInput: calling it threw on
    // every screen with a field in the web build. Phones are unchanged.
    if (Platform.OS === "web") return;
    const field = TextInput.State.currentlyFocusedInput();
    if (!field || !content.current) return;
    field.measureLayout(content.current, (_x, y, _w, h) => {
      const { offset, height } = at.current;
      const end = y + h + below + CLEAR;
      if (end > offset + height) scroll.current?.scrollTo({ y: end - height, animated: true });
      else if (y < offset) scroll.current?.scrollTo({ y: Math.max(0, y - CLEAR), animated: true });
    }, () => {});
  }, [scroll, below]);
  // The shrink seen in onLayout below is not enough alone: the simulator
  // showed the iPhone's number pad open on a page that never scrolled. Once
  // the keyboard is fully up (and the page has given way) is a sure moment.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => setTimeout(reveal, 80));
    return () => sub.remove();
  }, [reveal]);
  const props = {
    // React Native's types want the ref never empty; it is filled once the content is up.
    innerViewRef: content as RefObject<View>,
    scrollEventThrottle: 16,
    // An iPhone's number pad has no key that closes it: a drag of the page does.
    keyboardDismissMode: Platform.OS === "ios" ? ("on-drag" as const) : ("none" as const),
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { at.current.offset = e.nativeEvent.contentOffset.y; },
    onLayout: (e: LayoutChangeEvent) => {
      const height = e.nativeEvent.layout.height;
      const shrank = height < at.current.height;
      at.current.height = height;
      // After the smaller frame is on screen, so the scroll isn't held to the old one.
      if (shrank) setTimeout(reveal, 80);
    },
  };
  return { props, reveal };
}
