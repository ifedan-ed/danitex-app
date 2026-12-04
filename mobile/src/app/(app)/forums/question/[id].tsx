// Every thread about one bank question (the website's /forums/q/:id,
// web/src/forum/QuestionThreadsPage.tsx), where a question's explanation
// in Prep links to: the question, its threads, and a way to start another
// on its board, the post opening with the question as the website's does
// ({{question N}}, shown as the question on the website). danitex's videos
// that explain the question come under it, each with Discuss this video,
// which starts a thread opening with the question and that video.
import { useQuery } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { Text, View } from "react-native";

import { api } from "@/api/client";
import { MathText } from "@/components/MathText";
import { Screen } from "@/components/Screen";
import { Button, Card, Empty, ErrorBox, Loading, useText } from "@/components/ui";
import { gutter, useColors } from "@/lib/theme";
import { ThreadCard } from "@/features/learn/ForumParts";
import { VideoCard } from "@/features/learn/VideoCard";

export default function QuestionThreads() {
  const colors = useColors();
  const text = useText();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const q = useQuery({ queryKey: ["forums", "question", id], queryFn: () => api.get("/api/v1/forums/questions/{id}/threads", { params: { id } }), enabled: id > 0 });
  // The same key as the website's, shared by any screen that asks for these.
  const videos = useQuery({ queryKey: ["videos", "for-question", id], queryFn: () => api.get("/api/v1/videos/for-question/{id}", { params: { id } }), enabled: id > 0 });
  const d = q.data;
  const threads = d?.threads ?? [];
  const start = d?.board && d.question
    ? () => router.push({ pathname: "/forums/new", params: { board: d.board, question: String(id) } } as never) : undefined;
  return (
    <Screen title="Discussions" refreshing={q.isRefetching} onRefresh={() => q.refetch()} testID="question-threads">
      {q.isPending ? <Loading /> : q.error || !d ? <ErrorBox message={q.error?.message ?? "These discussions could not be opened."} onRetry={() => q.refetch()} /> : (
        <View style={{ paddingHorizontal: gutter, gap: 12 }}>
          <Text style={text.muted}>{`${threads.length} thread${threads.length === 1 ? "" : "s"} about this question: explanations, videos and other ways to see it.`}</Text>
          {d.question ? <Card><Text style={[text.label, { marginBottom: 6 }]}>The question</Text><MathText text={d.question.stem} style={{ color: colors.text, fontSize: 16.5, lineHeight: 24 }} selectable /></Card> : null}
          {start ? <Button kind="primary" icon="plus" label="Start a discussion" onPress={start} style={{ alignSelf: "flex-start" }} /> : null}
          {(videos.data ?? []).map((v) => (
            <View key={v.id} style={{ gap: 8 }}>
              <VideoCard video={v} />
              {d.board ? (
                <Button small icon="chat" label="Discuss this video" style={{ alignSelf: "flex-start" }} testID={`discuss-video-${v.id}`}
                  onPress={() => router.push({ pathname: "/forums/new", params: { board: d.board, question: String(id), video: String(v.id) } } as never)} />
              ) : null}
            </View>
          ))}
          {threads.length === 0 ? <Empty icon="forum" title="No discussions yet" text="Explain it in your own words, or share a video." /> : threads.map((t) => <ThreadCard key={t.id} t={t} />)}
        </View>
      )}
    </Screen>
  );
}
