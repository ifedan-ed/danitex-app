// Room under a bar at the foot of a screen. Screen keeps no bottom safe
// area (a tab's screen sits on the tab bar), and Android 15 draws every app
// edge to edge, so a bar at the bottom of a pushed screen (an exam's Next, a
// mark sheet's keypad, a Save button) sat under the gesture bar or the
// three buttons, found on an Android 15 emulator (2026-11-17). Every such
// bar pads its bottom by this: the phone's own inset, or the bar's usual
// padding where there is none (an iPhone with a Home button, a tablet).
//
// While the keyboard is up it covers the gesture bar, so the bar keeps only
// its own padding: with the inset as well, a blank strip sat between the
// message box and the keyboard (Android cloud test 2026-11-21).
import { useContext, useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/** The bottom padding for a bar at the foot of a screen: the larger of the
 * safe-area inset and `min`, the bar's own padding. */
export function bottomRoom(inset: number, min: number): number {
  return Math.max(inset, min);
}

/** bottomRoom with this phone's inset. Read from the context rather than
 * useSafeAreaInsets, which throws outside a SafeAreaProvider: a bar shown
 * without one (a test rendering one screen) keeps its own padding. */
export function useBottomRoom(min: number): number {
  const inset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return useKeyboardShown() ? min : bottomRoom(inset, min);
}

/** Whether the keyboard is up. iOS says before it moves (so a bar moves
 * with it), Android only after, as components/KeyboardRoom listens. */
export function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setShown(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setShown(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return shown;
}
