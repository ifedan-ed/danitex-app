// What comes after a question's explanation on the website
// (web/src/prep/RevealPanel.tsx with ExplainVideos.tsx and Discussions.tsx):
// danitex's videos that teach it (one made for this question first, then
// "See our video on <topic>" for the nearest topics up the tree that have
// one; GET /api/v1/videos/explaining/{id}) and, when other learners have
// talked about it, the way to those threads (GET /api/v1/forums/questions/
// discussed). Nothing is drawn while there is neither, and both are asked
// only for an explanation actually shown.
import { ScrollView, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";

import { api } from "@/api/client";
import { Button, useText } from "@/components/ui";
import { VideoCard } from "@/features/learn/VideoCard";
import { discussionsLabel, videoLines } from "./explaining";

export function RevealExtras({ questionId }: { questionId: number }) {
  const text = useText();
  const videos = useQuery({
    queryKey: ["videos", "explaining", questionId],
    queryFn: () => api.get("/api/v1/videos/explaining/{id}", { params: { id: questionId } }),
    staleTime: 5 * 60_000, retry: false,
  });
  const talk = useQuery({
    queryKey: ["forums", "discussed", questionId],
    queryFn: () => api.get("/api/v1/forums/questions/discussed", { query: { ids: [questionId] } }),
    staleTime: 60_000, retry: false,
  });
  const { own, topics } = videoLines(videos.data);
  const threads = (talk.data ?? []).find((d) => d.question_id === questionId)?.threads ?? 0;
  if (own.length === 0 && topics.length === 0 && threads === 0) return null;
  const groups = [
    ...(own.length ? [{ key: "own", head: own.length === 1 ? "Our video on this question" : "Our videos on this question", list: own }] : []),
    ...topics.map((t) => ({ key: `t${t.topic_id}`, head: `See our video on ${t.topic_name}`, list: t.videos ?? [] })),
  ];
  return (
    <View style={{ gap: 12 }} testID="reveal-extras">
      {groups.map((g) => (
        <View key={g.key} style={{ gap: 8 }}>
          <Text style={text.label}>{g.head}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {g.list.map((v) => <VideoCard key={v.id} video={v} width={240} />)}
          </ScrollView>
        </View>
      ))}
      {threads > 0 ? (
        <Button small icon="forum" label={discussionsLabel(threads)} style={{ alignSelf: "flex-start" }}
          onPress={() => router.push(`/forums/question/${questionId}` as never)} testID="reveal-discussions" />
      ) : null}
    </View>
  );
}
