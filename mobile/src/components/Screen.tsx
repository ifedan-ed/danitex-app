// A screen's frame: the safe area, a pushed screen's Back and title (or a
// tab's large title), and a scrolling body that refreshes on a pull. Every
// screen uses it, so they all start, scroll and refresh the same way.
import { useCallback, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";

import { useBrand } from "@/lib/brand";
import { usePageRoom } from "@/lib/page";
import { gutter, makeStyles } from "@/lib/theme";
import { Icon } from "./Icon";
import { KeyboardRoom, useFieldInView } from "./KeyboardRoom";
import { HoldScrollView } from "./ScrollHold";
import { plainTitle } from "@/features/shared/plainMath";

/** A pushed screen's Back and title. The title is one line of plain text, so
 * maths in it (a lab's, a lesson's, a conversation's) is written out in
 * Unicode here, once, for every screen. */
export function ScreenHead({ title, right, back = true }: { title: string; right?: ReactNode; back?: boolean }) {
  const st = useSt();
  return (
    <View style={st.head}>
      {back ? (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={st.back}
          accessibilityRole="button" accessibilityLabel="Back" hitSlop={6}>
          <Icon name="left" />
        </Pressable>
      ) : null}
      <Text style={[st.title, !back && st.big]} numberOfLines={1} accessibilityRole="header">{plainTitle(title)}</Text>
      {right}
    </View>
  );
}

/** The pull-to-refresh wheel, shown only for a pull the person made. A
 * screen's `refreshing` is its query refetching, which is also true when it
 * reloads by itself (opening with saved data, coming back to the app). On
 * iPhone a wheel switched on then, with no pull, stuck at the top of the
 * page and pushed it down (the owner's screenshots, 2026-11-13). So the wheel
 * follows `refreshing` only from a pull until that refetch ends. */
export function usePullRefresh(refreshing: boolean | undefined, onRefresh: (() => void) | undefined) {
  const [pulled, setPulled] = useState(false);
  // The pull ends when `refreshing` turns false. That is noticed in the
  // render that sees the change (React's "adjusting state when a prop
  // changes"), not in an effect after it, which drew the wheel once more
  // and then again without it. Only a change counts: a pull made while
  // `refreshing` is still false stands until its refetch starts and ends.
  const [was, setWas] = useState(refreshing);
  if (was !== refreshing) {
    setWas(refreshing);
    if (!refreshing) setPulled(false);
  }
  const pull = useCallback(() => { setPulled(true); onRefresh?.(); }, [onRefresh]);
  return { refreshing: pulled && !!refreshing, onRefresh: pull };
}

export function Screen({ title, back = true, right, children, refreshing, onRefresh, scroll = true, contentStyle, footer, testID, scrollRef, onScrollY }: {
  title?: string; back?: boolean; right?: ReactNode; children: ReactNode; refreshing?: boolean; onRefresh?: () => void;
  scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; footer?: ReactNode; testID?: string;
  /** For a screen that scrolls itself to something (a chapter following its
   * recording): the body's scroller, and how far down it is as it moves. */
  scrollRef?: Ref<ScrollView>; onScrollY?: (y: number) => void;
}) {
  const b = useBrand();
  const st = useSt();
  const wheel = usePullRefresh(refreshing, onRefresh);
  const { side } = usePageRoom();
  const column = side > 0 && { marginHorizontal: side };
  // Every scrolling screen gives way to the keyboard and keeps the field
  // being typed in, and the button just under it, in view: a form's button
  // (Delete my account, under its DELETE box) sat behind the keyboard, found
  // recording the App Review video (2026-11-13).
  const own = useRef<ScrollView>(null);
  // The caller's scrollRef is handed the same scroller, through React's own
  // way of giving a ref to a parent (set as the screen is committed, cleared
  // as it goes), rather than by writing into the caller's ref by hand. A
  // screen that does not scroll has no scroller to give (null). No list of
  // dependencies: it is handed again after every commit, so a scroller
  // that comes or goes (scroll switched) is never missed.
  useImperativeHandle(scrollRef, () => own.current as ScrollView);
  const field = useFieldInView(own, { below: 72 });
  return (
    <SafeAreaView style={st.safe} edges={["top", "left", "right"]} testID={testID}>
      {title ? <View style={column}><ScreenHead title={title} back={back} right={right} /></View> : null}
      {scroll ? (
        <KeyboardRoom>
          <HoldScrollView ref={own} contentContainerStyle={[st.body, contentStyle, column]} keyboardShouldPersistTaps="handled"
            {...field}
            onScroll={(e) => { field.onScroll(e); onScrollY?.(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16}
            refreshControl={onRefresh ? <RefreshControl refreshing={wheel.refreshing} onRefresh={wheel.onRefresh} tintColor={b.primary} /> : undefined}>
            {children}
          </HoldScrollView>
        </KeyboardRoom>
      ) : <View style={[{ flex: 1 }, contentStyle, column]}>{children}</View>}
      {footer ? <View style={column}>{footer}</View> : null}
    </SafeAreaView>
  );
}

const useSt = makeStyles((colors) => ({
  safe: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 6, minHeight: 56 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, color: colors.text, fontSize: 21, fontWeight: "800", letterSpacing: -0.3 },
  big: { fontSize: 30, letterSpacing: -0.6, paddingHorizontal: gutter - 8, paddingTop: 6 },
  body: { paddingBottom: 40 },
}));
