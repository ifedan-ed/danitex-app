// Night reading's layer (lib/night.tsx): a see-through amber view over the
// whole screen while the tint shows, taking no touches, so every tap,
// scroll and drawing stroke goes to what is under it. Laid at the app's
// root (app/_layout.tsx) and inside every Modal (components/Modal), since a
// modal is a window of its own above the root. Screen readers never meet
// it: it is a filter, not something on the screen.
import { StyleSheet, View } from "react-native";

import { tintFor, useNightShowing } from "@/lib/night";
import { useScheme } from "@/lib/theme";

export function NightTint() {
  const strength = useNightShowing();
  const scheme = useScheme();
  if (!strength) return null;
  return (
    <View pointerEvents="none" testID="night-tint" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: tintFor(scheme, strength), zIndex: 2147483000, elevation: 1000 }]} />
  );
}
