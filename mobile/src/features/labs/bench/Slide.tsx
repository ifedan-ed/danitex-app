// A slider for something on the bench moved by hand (an eye, a pin, a knife
// edge, a rheostat's contact): dragged for the large movement, nudged a
// step at a time with the arrows either side for the last hair (the
// website's Slide.tsx, the same props, with the app's icon names). It says
// where the thing is only in words, never as a reading.
//
// React Native has no slider of its own and the app adds no native module
// for one, so the track is drawn here and dragged with the responder
// system, which works the same on iPhone, Android and the web build. A tap
// on the track jumps there; a drag follows the finger; the arrows (and a
// screen reader's swipe up and down, as "adjustable") move one step.
import { useState, type ReactNode } from "react";
import { Pressable, View, type GestureResponderEvent, type LayoutChangeEvent } from "react-native";

import { Icon, type IconName } from "@/components/Icon";
import { tap } from "@/components/ui";
import { makeStyles, useColors } from "@/lib/theme";
import { BenchNote, Label } from "./kit";
import { Pointed } from "./Pointed";

export function Slide({ id, label, value, max, onChange, less, more, says, note, leap, farLess, farMore, lessIcon = "left", moreIcon = "right", pointed }: {
  id: string;
  label: string;
  /** The position, in steps from 0 to max. */
  value: number;
  max: number;
  onChange: (step: number) => void;
  /** What the two arrows are called. */
  less: string;
  more: string;
  /** What a screen reader says for the position. */
  says: string;
  note?: ReactNode;
  /** With a leap, a second pair of arrows moves this many steps at once,
   * called farLess and farMore (or less and more with "a little" made
   * "further"). */
  leap?: number;
  farLess?: string;
  farMore?: string;
  lessIcon?: IconName;
  moreIcon?: IconName;
  pointed?: true;
}) {
  const sl = useSl();
  const move = (to: number) => onChange(Math.min(max, Math.max(0, Math.round(to))));
  const [width, setWidth] = useState(1);
  // The responder props are plain handlers made each render, so they always
  // see this render's value and width (no refs, no stale closures).
  const fromX = (e: GestureResponderEvent) => move((e.nativeEvent.locationX / Math.max(1, width)) * max);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const share = max > 0 ? value / max : 0;
  return (
    <Pointed on={pointed}>
      <View style={sl.box} nativeID={id}>
        <Label>{label}</Label>
        <View style={sl.row}>
          {leap ? <Arrow icon="previous" label={farLess ?? less.replace("a little", "further")} onPress={() => move(value - leap)} /> : null}
          <Arrow icon={lessIcon} label={less} onPress={() => move(value - 1)} />
          <View style={sl.trackBox} onLayout={onLayout} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
            // A drag along the track keeps it, rather than scrolling the page.
            onResponderTerminationRequest={() => false} onResponderGrant={fromX} onResponderMove={fromX}
            accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: says }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(e) => move(value + (e.nativeEvent.actionName === "increment" ? 1 : -1))}>
            <View pointerEvents="none" style={sl.track}>
              <View style={[sl.fill, { width: `${share * 100}%` }]} />
            </View>
            <View pointerEvents="none" style={[sl.thumb, { left: share * width - 13 }]} />
          </View>
          <Arrow icon={moreIcon} label={more} onPress={() => move(value + 1)} />
          {leap ? <Arrow icon="next" label={farMore ?? more.replace("a little", "further")} onPress={() => move(value + leap)} /> : null}
        </View>
        {typeof note === "string" ? <BenchNote text={note} /> : note}
      </View>
    </Pointed>
  );
}

function Arrow({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const colors = useColors();
  const sl = useSl();
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
      style={({ pressed }) => [sl.arrow, pressed && { backgroundColor: colors.pressed }]}>
      <Icon name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

const useSl = makeStyles((colors) => ({
  box: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  arrow: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  trackBox: { flex: 1, height: 44, justifyContent: "center" },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.pressed, overflow: "hidden", marginHorizontal: 0 },
  fill: { height: 8, backgroundColor: colors.primaryLine },
  thumb: { position: "absolute", top: 9, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.primary },
}));
