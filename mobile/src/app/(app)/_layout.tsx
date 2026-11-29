// Everything behind sign-in: the tabs, and the screens opened from them.
// Both apps share this tree; each app's tab bar shows only its own tabs
// ((tabs)/_layout.tsx), and a screen of the other app is never linked to.
//
// A demo session (danitex School's "Try the demo") has the demo's strip
// over every screen, as the website has. The strip takes the top of the
// screen, status bar included, and the screens under it get a safe-area
// provider of their own: it measures from where it is drawn, so they no
// longer leave room for a status bar that is now above the strip.
//
// Every screen, and the strip, are drawn afresh when the phone's text size
// changes (lib/fontScale.tsx says why).
import { Stack } from "expo-router";
import { View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { DemoBanner } from "@/features/school/DemoSignIn";
import { AskTutorProvider } from "@/features/learn/AskTutor";
import { FontScaleRemount } from "@/lib/fontScale";
import { useSession } from "@/lib/session";
import { useColors } from "@/lib/theme";

export const unstable_settings = { anchor: "(tabs)" };

// The tutor's "Ask about this" sheet is opened from many screens (the
// player, the review, saved questions, a pack, a lesson), so it lives once
// over them all.
function Screens() {
  const colors = useColors();
  return (
    <AskTutorProvider>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: "slide_from_right" }}
        screenLayout={({ children }) => <FontScaleRemount>{children}</FontScaleRemount>}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </AskTutorProvider>
  );
}

export default function AppLayout() {
  const { demo } = useSession();
  const insets = useSafeAreaInsets();
  const colors = useColors();
  if (!demo) return <Screens />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FontScaleRemount><DemoBanner topInset={insets.top} /></FontScaleRemount>
      <SafeAreaProvider><Screens /></SafeAreaProvider>
    </View>
  );
}
