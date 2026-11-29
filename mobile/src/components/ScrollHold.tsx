// A page that stops scrolling while a finger draws on something inside it
// (the construction sheet). An iPhone's scroll view starts its own pan as
// soon as the finger moves up or down and takes the touch away mid-line,
// and an Android one intercepts a stroke that moves straight away (an
// Android phone, 2026-11-22: the page scrolled 350 to 550 pixels and the
// line was a stub). So the drawing claims its touch and blocks the native
// responder (its onResponderGrant returns true), and the page's scrolling
// is turned off at once, on the native view itself, for the length of the
// stroke: a re-render alone lands too late for a finger that moves at once.
//
// The hold lives in this wrapper, not in the screen that renders it: the
// children are the screen's own elements, unchanged when the hold changes,
// so React redraws the scroll view and nothing inside it. A drawing outside
// any of these pages holds nothing (the default is a no-op).
import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { ScrollView, View, type ScrollViewProps } from "react-native";

const Hold = createContext<(held: boolean) => void>(() => {});

/** Stop (true) or let go of (false) the page's scrolling. */
export const useScrollHold = () => useContext(Hold);

// The page's foot: something inside the page that must stay on the screen
// while the page scrolls under it (the construction sheet's step, which is
// read while drawing). A scroll view has no "fixed" child, so the page
// lends a place under itself, above whatever bar the screen has at its own
// foot. null where the page is not one of these: the caller then shows the
// thing in the page instead.
const Foot = createContext<((foot: ReactNode) => void) | null>(null);

/** Whether the page this is in has a foot to stand something in. */
export const useHasScreenFoot = (): boolean => useContext(Foot) !== null;

/** Stands `foot` at the foot of the page for as long as the caller is on
 * it. `foot` is kept by the caller (useMemo): a new element each render
 * would be put up again each render. */
export function useScreenFoot(foot: ReactNode): void {
  const put = useContext(Foot);
  useEffect(() => {
    put?.(foot);
    return () => put?.(null);
  }, [put, foot]);
}

/** A ScrollView whose scrolling a drawing inside it can hold, with a foot
 * under it for what the page wants kept in view. */
export const HoldScrollView = forwardRef<ScrollView, ScrollViewProps>(function HoldScrollView({ scrollEnabled = true, children, ...rest }, ref) {
  const [held, setHeld] = useState(false);
  const [foot, setFoot] = useState<ReactNode>(null);
  const view = useRef<ScrollView>(null);
  useImperativeHandle(ref, () => view.current as ScrollView, []);
  // The native view first, in the same moment as the touch; the state
  // after, so the next render says the same.
  const hold = useCallback((on: boolean) => {
    try { (view.current as unknown as { setNativeProps?: (p: object) => void } | null)?.setNativeProps?.({ scrollEnabled: scrollEnabled && !on }); }
    catch { /* a platform without setNativeProps: the render below does it */ }
    setHeld(on);
  }, [scrollEnabled]);
  return (
    <Hold.Provider value={hold}>
      <Foot.Provider value={setFoot}>
        {/* The scroll view fills what the foot leaves, as it filled the whole place before there was one. */}
        <View style={{ flex: 1, minHeight: 0 }}>
          <ScrollView ref={view} scrollEnabled={scrollEnabled && !held} {...rest}>{children}</ScrollView>
          {foot}
        </View>
      </Foot.Provider>
    </Hold.Provider>
  );
});
