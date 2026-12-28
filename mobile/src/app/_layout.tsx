// The app's root: the cache kept on the phone, who is signed in, the brand,
// toasts, night reading's tint, and which screens can be reached.
//
// Signed out, danitex Prep shows sign-in; danitex School first asks which
// school (find-school), then signs in at that school's address. Signed in,
// both show their tabs ((app)/(tabs)), each app its own set.
import { useEffect, useMemo } from "react";
import { AppState, Platform, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import * as Notifications from "expo-notifications";
import { DarkTheme, DefaultTheme, router, SplashScreen, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { NightTint } from "@/components/NightTint";
import { ErrorBox, ToastHost } from "@/components/ui";
import { BrandProvider } from "@/lib/brand";
import { takeLink, useHeldLink } from "@/lib/incoming";
import { openLink } from "@/lib/links";
import { refreshOnResume } from "@/lib/queryMeta";
import { VARIANT } from "@/lib/config";
import { appRouteFor } from "@/lib/push";
import { SessionProvider, useSession } from "@/lib/session";
import { forgetPerson } from "@/lib/wipe";
import { NightProvider, useNightLoaded } from "@/lib/night";
import { barStyle, useLightBarClaimed } from "@/lib/statusBar";
import { SchemeProvider, useColors, useScheme } from "@/lib/theme";

const WEEK = 7 * 24 * 3600_000;

// What the server said last stays on the phone for a week (docs/mobile-apps.md,
// "Low data": keep the last results, notices and lessons on the phone, and
// only fetch what changed): the app opens at once and reads without a
// connection, and each screen refreshes from the server when there is one.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, gcTime: WEEK, retry: 1, networkMode: "offlineFirst", refetchOnReconnect: true, refetchOnWindowFocus: false },
    mutations: { networkMode: "offlineFirst" },
  },
});

const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: "dx:cache", throttleTime: 1000 });

// Signing out takes the cache off the phone too: the next person must not
// open on the last one's results. With it goes everything else the person
// left here (lib/wipe.ts: unsent marks, packs, downloaded files, a help
// chat). Each is tried even if another fails, so one bad file does not
// leave the rest behind.
const forgetCache = async () => {
  queryClient.clear();
  await Promise.allSettled([persister.removeClient(), forgetPerson()]);
};

// Back to the front: what is on screen is read again, except a sitting in
// progress or a dealt question (lib/queryMeta.ts says why).
AppState.addEventListener("change", (s) => {
  if (s === "active") void refreshOnResume(queryClient);
});

// A notice that arrives while the app is open shows as a banner too.
if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

// The navigator's own colours (what shows behind a screen as it slides in)
// and the status bar's, from the scheme on screen: light or dark as the
// phone is set.
export function NavTheme({ children }: { children: React.ReactNode }) {
  const scheme = useScheme();
  const c = useColors();
  const theme = useMemo(() => {
    const base = scheme === "dark" ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, background: c.bg, card: c.card, text: c.text, border: c.border, primary: c.primary } };
  }, [scheme, c]);
  // The window behind the app (seen as a keyboard opens or a screen
  // rotates) in the same ground, so dark never flashes light.
  useEffect(() => { if (Platform.OS !== "web") SystemUI.setBackgroundColorAsync(c.bg).catch(() => {}); }, [c.bg]);
  // The status bar's text follows the scheme as the phone changes it with
  // the app open. The <StatusBar> below sends a style only when its props
  // differ from what it last sent, so once the bar was set apart from it
  // (iOS redraws the bar itself as its appearance changes) it stayed black
  // on black until the app was opened again (iPhone test, 2026-11-21). The
  // style is set outright on every change of scheme and on every return to
  // the app.
  // A screen with a dark header in both schemes claims light words while in
  // front (lib/statusBar.ts); the claim is read here, the bar's one setting.
  const claimed = useLightBarClaimed();
  const bar = barStyle(scheme, claimed);
  useEffect(() => {
    const set = () => StatusBar.setStyle(bar, true);
    set();
    // Again a moment later, after iOS has finished redrawing for the change.
    const t = setTimeout(set, 300);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") set(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, [bar]);
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={bar} />
      {children}
    </ThemeProvider>
  );
}

// The splash stays up until the stored sign-in is read, so no screen asks
// the server anything before it has this phone's token. Give the night
// reading setting up to 2.5 seconds to tint the first frame (lib/night.tsx).
SplashScreen.preventAutoHideAsync().catch(() => {});

const E2E = process.env.EXPO_PUBLIC_E2E === "1";

function RootNavigator() {
  const { ready, signedIn, school, restoreProblem } = useSession();
  const nightLoaded = useNightLoaded();
  useEffect(() => { if (ready && nightLoaded) SplashScreen.hide(); }, [ready, nightLoaded]);
  // A tap on a notice opens what it is about (docs/push.md: its `link`).
  useEffect(() => {
    if (Platform.OS === "web" || !signedIn) return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const link = (r.notification.request.content.data as { link?: string } | undefined)?.link;
      router.push(appRouteFor(link) as never);
    });
    return () => sub.remove();
  }, [signedIn]);
  // A link that opened the app from outside (lib/incoming.ts), opened once
  // somebody is signed in: at once, or after choosing the school and
  // signing in.
  const held = useHeldLink();
  useEffect(() => {
    if (!ready || !signedIn || !held) return;
    const url = takeLink();
    if (url) openLink(url);
  }, [ready, signedIn, held]);
  const c = useColors();
  if (restoreProblem) return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: c.bg }} onLayout={() => SplashScreen.hide()}>
      <ErrorBox message={restoreProblem.retry
        ? "We couldn’t read your saved sign-in. Unlock your device and try again."
        : "Checking your saved sign-in…"} onRetry={restoreProblem.retry} />
    </View>
  );
  if (!ready) return null;
  const needSchool = VARIANT === "school" && !school;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && needSchool}>
        <Stack.Screen name="find-school" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && !needSchool}>
        <Stack.Screen name="signin" options={{ animation: "fade" }} />
      </Stack.Protected>
      <Stack.Protected guard={E2E}>
        <Stack.Screen name="e2e-signin" />
        <Stack.Screen name="e2e-richtext" />
      </Stack.Protected>
    </Stack>
  );
}

function Branded({ children }: { children: React.ReactNode }) {
  const { school } = useSession();
  return <BrandProvider colour={VARIANT === "school" ? school?.primary_colour : null}>{children}</BrandProvider>;
}

export default function RootLayout() {
  // The gesture handlers' root (components/StrokeSurface.tsx): a drawing's
  // stroke on Android is a native pan, recognised here above every page's
  // scroll view so that the scroll view never takes it.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <PersistQueryClientProvider client={queryClient}
        persistOptions={{ persister, maxAge: WEEK, buster: "1", dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" && !q.meta?.noPersist } }}>
        <SessionProvider onSignOut={forgetCache}>
          <SchemeProvider>
            <NightProvider>
              <Branded>
                <NavTheme>
                  <ToastHost>
                    <RootNavigator />
                  </ToastHost>
                </NavTheme>
              </Branded>
              {/* Night reading's tint (lib/night.tsx), over every screen and
                  toast; each Modal lays its own (components/Modal). */}
              <NightTint />
            </NightProvider>
          </SchemeProvider>
        </SessionProvider>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

