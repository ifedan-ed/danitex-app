// The guide's ring around the part of the bench the step in hand is about
// (the website's data-pointed outline, guide.css). On a phone the coach and
// the bench share one narrow column, so the ring is what joins the words
// to the thing: a primary-coloured outline that breathes gently. The ring's
// room is kept when it is off, so the bench does not jump when the step
// moves on, and it takes none from the part it rings.
import { useEffect, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Circle } from "react-native-svg";

import { makeStyles, palettes } from "@/lib/theme";

export function Pointed({ on, children, style, testID }: { on?: true | boolean; children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const ring = useRing();
  const [pulse] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!on) return undefined;
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    // A learner who asks for less motion sees the ring still.
    AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (!live || still) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 0.45, duration: 900, useNativeDriver: false }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: false }),
      ]));
      loop.start();
    }).catch(() => {});
    return () => { live = false; loop?.stop(); pulse.setValue(1); };
  }, [on, pulse]);
  return (
    <View testID={testID} accessibilityHint={on ? "The step in hand is about this" : undefined} style={[ring.box, style]}>
      {on ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, ring.ring, { opacity: pulse }]} /> : null}
      {children}
    </View>
  );
}

/** The same ring inside a drawing: a dashed circle round a part of the apparatus. */
// The ring drawn on a bench drawing: the drawing's light colours, as it
// sits on paper (kit.tsx).
export function PointRing({ on, cx, cy, r }: { on?: true | boolean; cx: number; cy: number; r: number }) {
  if (!on) return null;
  return <Circle cx={cx} cy={cy} r={r} fill="none" stroke={palettes.light.primary} strokeWidth={2.5} strokeDasharray="6 4" />;
}

const useRing = makeStyles((colors) => ({
  // The ring sits on the column's own edges, never outside them: the part
  // is inset by the ring's room whether it is pointed at or not, so nothing
  // moves when the step moves on.
  box: { padding: 6 },
  ring: { borderRadius: 14, borderWidth: 2, borderColor: colors.primary },
}));
