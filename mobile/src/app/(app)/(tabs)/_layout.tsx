// The tab bar. danitex Prep: Home, Practice, Learn, Tutor, More, as a
// learner's day goes on the website. danitex School: Home, then the daily
// thing of the view the person is in (Scores for the office or staff who
// teach, Results for a student or a parent; lib/roles.ts, so a principal
// with a child has Scores as Principal and Results as Parent), Notices, and
// More. A tab of the other app is hidden (href
// null): one tree serves both apps, and a hidden tab cannot be reached.
import { Text } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon, type IconName } from "@/components/Icon";
import { useBrand } from "@/lib/brand";
import { VARIANT } from "@/lib/config";
import { tabsFor } from "@/features/school/dashboard";
import { useSchoolRoles } from "@/lib/roles";
import { useColors } from "@/lib/theme";

/** The most a tab label grows with the phone's text size. */
const TAB_TEXT_SCALE = 1.2;

type Tab = { name: string; title: string; icon: IconName };

const PREP: Tab[] = [
  { name: "index", title: "Home", icon: "home" },
  { name: "practice", title: "Practice", icon: "target" },
  { name: "learn", title: "Learn", icon: "book" },
  { name: "tutor", title: "Tutor", icon: "sparkles" },
  { name: "more", title: "More", icon: "menu" },
];

const ALL = ["index", "practice", "learn", "tutor", "results", "scores", "notices", "more"];

// The bar's own height above the phone's home indicator. React Navigation's
// default is UIKit's 49, measured for its 10-point labels; ours are 11.5
// and bold under a 24-point icon (5 + 28 + 16 + 5 with the item's padding),
// so at 49 the labels' lower halves were cut off ("Home", "Practice").
const TAB_BAR_HEIGHT = 56;

export default function TabsLayout() {
  const b = useBrand();
  const colors = useColors();
  const roles = useSchoolRoles();
  // Setting a height replaces the library's own sum with the inset, so the
  // inset is added back here. The library also takes the larger side inset
  // off both ends of the bar, which cuts the names short beside the closed
  // iPhone Duo's clock; that strip ends far above the bar, so: no padding.
  const insets = useSafeAreaInsets();
  const tabs: Tab[] = VARIANT === "prep" ? PREP : tabsFor(roles);
  const shown = new Map(tabs.map((t) => [t.name, t]));
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: b.primary,
        tabBarInactiveTintColor: colors.subtle,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: TAB_BAR_HEIGHT + insets.bottom, paddingHorizontal: 0 },
        // The labels grow a little with the phone's text size, never past
        // the fifth of the bar each has: at 200% they were cut ("Pract…").
        tabBarLabel: ({ color, children }) => (
          <Text style={{ fontSize: 11.5, fontWeight: "700", color }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            maxFontSizeMultiplier={TAB_TEXT_SCALE}>{children}</Text>
        ),
      }}
    >
      {ALL.map((name) => {
        const t = shown.get(name);
        return (
          <Tabs.Screen key={name} name={name} options={t
            ? { title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} size={24} color={String(color)} /> }
            : { href: null }} />
        );
      })}
    </Tabs>
  );
}
