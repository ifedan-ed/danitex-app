// One board's threads, in the website's four orders and a page at a time
// (features/learn/ForumThreads), with a button to start a thread where this
// person may. A board only the danitex team starts threads on says so, as
// the website does, so a learner knows they can still reply.
import { Text, View } from "react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";

import { api } from "@/api/client";
import { Screen } from "@/components/Screen";
import { Button, Note, useText } from "@/components/ui";
import { gutter, makeStyles } from "@/lib/theme";
import { ForumThreads, useThreadPlace } from "@/features/learn/ForumThreads";
import { useBottomRoom } from "@/lib/bottomRoom";

export default function Board() {
  const st = useSt();
  const text = useText();
  // Over the gesture bar, not under it (lib/bottomRoom).
  const footBottom = useBottomRoom(24);
  const slug = String(useLocalSearchParams<{ slug: string }>().slug);
  const place = useThreadPlace();
  const { sort, page } = place;
  const board = useQuery({
    queryKey: ["forums", "board", slug, sort, page], placeholderData: keepPreviousData,
    queryFn: () => api.get("/api/v1/forums/boards/{slug}", { params: { slug }, query: { sort, page } }),
  });
  const d = board.data;
  return (
    <Screen title={d?.board.name ?? "Board"} refreshing={board.isRefetching && !board.isPlaceholderData} onRefresh={() => board.refetch()}
      footer={d?.can_start ? (
        <View style={[st.foot, { paddingBottom: footBottom }]}><Button kind="primary" icon="plus" label="New thread" onPress={() => router.push({ pathname: "/forums/new", params: { board: slug } })} /></View>
      ) : null}>
      <View style={{ paddingHorizontal: gutter, gap: 12 }}>
        {d?.board.description ? <Text style={text.muted}>{d.board.description}</Text> : null}
        {d && d.board.posting === "staff" && !d.can_start ? <Note text="The danitex team posts here. You can reply to any thread." /> : null}
        <ForumThreads list={d?.list} pending={board.isPending} error={board.error} onRetry={() => board.refetch()} place={place}
          emptyText={d?.can_start ? "Start the first one." : undefined} />
      </View>
    </Screen>
  );
}

const useSt = makeStyles((colors) => ({
  foot: { padding: gutter, paddingBottom: 24, backgroundColor: colors.bg },
}));
