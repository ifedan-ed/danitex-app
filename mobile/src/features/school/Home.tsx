// danitex School's Home: a greeting under the school's own colour, the
// daily things of the view the person is in (dashboard.ts tilesFor: a
// teacher's score entry first), and the newest notice, so the app opens on
// what the person came for. Somebody with roles in several views (a
// principal with a child at the school) changes view from the pill under
// the greeting (ViewSwitcher.tsx), as on the website.
import { router } from "expo-router";
import { Pressable, RefreshControl, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { api } from "@/api/client";
import { Icon } from "@/components/Icon";
import { usePullRefresh } from "@/components/Screen";
import { Card, Loading, SectionTitle, tap } from "@/components/ui";
import { plainExcerpt } from "@/features/shared/plainMath";
import { useBrand } from "@/lib/brand";
import { oneColumnAt } from "@/lib/fontScale";
import { useColumns } from "@/lib/grid";
import { greetingName } from "@/lib/names";
import { useSchoolRoles } from "@/lib/roles";
import { useSession } from "@/lib/session";
import { useLightStatusBar } from "@/lib/statusBar";
import { usePageRoom } from "@/lib/page";
import { gutter, makeStyles, radius, useColors } from "@/lib/theme";
import { shortDate } from "./calendar";
import { greeting, latestNotice } from "./dashboard";
import { openTile, useTiles } from "./tiles";
import { ViewPill } from "./ViewSwitcher";

export function SchoolHome() {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const { school } = useSession();
  const roles = useSchoolRoles();
  const me = useQuery({ queryKey: ["auth", "me"], queryFn: () => api.get("/api/v1/auth/me"), staleTime: 10 * 60_000 });
  const notices = useQuery({ queryKey: ["school", "notices"], queryFn: () => api.get("/api/v1/school/announcements") });
  // The wheel only for a pull, as every Screen does (Screen.tsx, usePullRefresh).
  const wheel = usePullRefresh(notices.isRefetching, () => { notices.refetch(); me.refetch(); });
  const tiles = useTiles(roles);
  // Past "Mallam", "Alhaja", "Engr" and the rest; nobody's email (lib/names.ts).
  const first = greetingName(me.data?.name);
  // Two tiles a row that meet both margins on any width (lib/grid.ts); one
  // a row at the largest text sizes, where a title would break mid-word.
  const cols = useColumns(oneColumnAt(useWindowDimensions().fontScale) ? 1 : 2, GAP, gutter);
  // The newest for the view shown, not for every role held (dashboard.ts).
  const latest = latestNotice(notices.data?.announcements, roles.view);
  const top = useSafeAreaInsets().top;
  const { side } = usePageRoom();
  // The hero is dark in both schemes: the clock and the battery in white.
  useLightStatusBar();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["left", "right"]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.onPrimary} />}>
        <SafeAreaView edges={["top"]} style={[st.hero, { backgroundColor: b.deep }, side > 0 && { paddingHorizontal: gutter + 4 + side }]}>
          <Text style={st.school} numberOfLines={1}>{school?.name ?? ""}</Text>
          <Text style={st.hello} testID="home-greeting">{`${greeting()}${first ? `, ${first}` : ""}`}</Text>
          {school?.motto ? <Text style={st.motto} numberOfLines={2}>{school.motto}</Text> : null}
          <ViewPill />
        </SafeAreaView>
        <View style={side > 0 && { marginHorizontal: side }}>
        {!roles.ready ? <Loading /> : (
          <View style={st.grid} onLayout={cols.onLayout} testID={`home-${roles.view ?? "none"}`}>
            {tiles.map((t) => (
              <Pressable key={t.key} onPress={() => { tap(); openTile(t); }} testID={`tile-${t.key}`}
                style={({ pressed }) => [st.tile, { width: cols.itemWidth }, pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={`${t.title}. ${t.sub}`}>
                <View style={[st.tileIcon, { backgroundColor: b.soft }]}><Icon name={t.icon} size={24} color={b.primary} /></View>
                <Text style={st.tileTitle} maxFontSizeMultiplier={TITLE_SCALE}>{t.title}</Text>
                <Text style={st.tileSub} numberOfLines={2}>{t.sub}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {/* "No role" only to somebody with none here: a role with no tile
            of its own on the phone is sent to the website instead. */}
        {roles.ready && !roles.view ? <Text style={st.none}>Your school has not given you a role on danitex yet. Ask the school office.</Text> : null}
        {roles.ready && roles.view && !tiles.length ? <Text style={st.none}>{"Your work here is on the school's website, under More."}</Text> : null}
        {latest ? (
          <>
            <SectionTitle title="Latest notice" right={<Pressable onPress={() => router.push("/notices")} hitSlop={8} accessibilityRole="button"><Text style={[st.all, { color: b.primary }]}>All notices</Text></Pressable>} />
            <Card style={{ marginHorizontal: gutter, gap: 4 }} onPress={() => router.push("/notices")}>
              <Text style={st.nTitle}>{latest.title}</Text>
              {/* A preview: the notice's words without its Markdown; All notices draws it in full. */}
              <Text style={st.nBody} numberOfLines={3}>{plainExcerpt(latest.body)}</Text>
              <Text style={st.nMeta}>{`${latest.posted_by} · ${shortDate(latest.posted_at)}`}</Text>
            </Card>
          </>
        ) : null}
        </View>
      </ScrollView>
      {/* The strip under the phone's clock, in the hero's colour and above
          the page: the hero scrolls away under it, where the school's name
          and the greeting ran beneath the clock and the battery once a
          longer Home was scrolled (a parent's, walkthrough 2026-11-28). */}
      <View pointerEvents="none" style={[st.statusBar, { height: top, backgroundColor: b.deep }]} testID="home-status-bar" />
    </SafeAreaView>
  );
}

const GAP = 12;
// A tile's title grows with the text size up to this, which still fits the
// longest one-word title ("Assignments") across a phone in one line.
const TITLE_SCALE = 2.4;

const useSt = makeStyles((colors) => ({
  // The hero is the school's deep colour, dark in both schemes (brandFrom),
  // so its words stay white in both.
  statusBar: { position: "absolute", top: 0, left: 0, right: 0 },
  hero: { paddingHorizontal: gutter + 4, paddingTop: 18, paddingBottom: 30, borderBottomLeftRadius: 26, borderBottomRightRadius: 26 },
  school: { color: "rgba(255,255,255,0.8)", fontSize: 13.5, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase", marginTop: 6 },
  hello: { color: "#fff", fontSize: 28, fontWeight: "800", letterSpacing: -0.5, marginTop: 6 },
  motto: { color: "rgba(255,255,255,0.8)", fontSize: 14.5, marginTop: 4, fontStyle: "italic" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, paddingHorizontal: gutter, marginTop: -16 },
  tile: { backgroundColor: colors.card, borderRadius: radius + 2, padding: 14, borderWidth: 1, borderColor: colors.line, ...colors.shadow, minHeight: 128 },
  tileIcon: { width: 42, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  tileTitle: { color: colors.text, fontSize: 16, fontWeight: "800" },
  tileSub: { color: colors.muted, fontSize: 13, marginTop: 2, lineHeight: 17 },
  // Clear of the hero, which the tile grid overlaps by 16.
  none: { color: colors.muted, fontSize: 15, padding: gutter, paddingTop: 28, textAlign: "center" },
  all: { fontSize: 15, fontWeight: "600" },
  nTitle: { color: colors.text, fontSize: 16.5, fontWeight: "800" },
  nBody: { color: colors.text, fontSize: 14.5, lineHeight: 20 },
  nMeta: { color: colors.muted, fontSize: 13, marginTop: 2 },
}));
