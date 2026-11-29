// A video in a list: a dark frame with the play mark and its length, then
// its title and topic. danitex's videos have no stored still, so the frame
// is drawn; it reads as a video at a glance, and costs no data. Under the
// topic, the languages its captions are in, as the website's card says.
import { Text, View } from "react-native";
import { router } from "expo-router";

import type { Video, VideoHit } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { Card } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles } from "@/lib/theme";
import { captionsLine } from "./captions";
import { duration } from "./video";
import { plainTitle } from "@/features/shared/plainMath";

export function VideoCard({ video, width }: { video: Video | VideoHit; width?: number }) {
  const b = useBrand();
  const st = useSt();
  const topic = "subject_name" in video ? [video.subject_name, video.topic_name].filter(Boolean).join(" · ") : video.topic_name ?? "";
  const captions = video.captions ?? [];
  return (
    <Card style={[{ padding: 0, overflow: "hidden" }, width ? { width } : null]} onPress={() => router.push(`/learn/video/${video.id}`)} testID={`video-${video.id}`}>
      <View style={[st.frame, { backgroundColor: b.deep }]}>
        <View style={st.play}><Icon name="play" size={22} color={b.deep} /></View>
        {video.duration_seconds ? <Text style={st.len}>{duration(video.duration_seconds)}</Text> : null}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        <Text style={st.title} numberOfLines={2}>{plainTitle(video.title)}</Text>
        {topic ? <Text style={st.topic} numberOfLines={1}>{topic}</Text> : null}
        {captions.length ? <Text style={st.topic} numberOfLines={1}>{captionsLine(captions)}</Text> : null}
      </View>
    </Card>
  );
}

// The frame is a pretend video still on the brand's deep ground (dark in both
// schemes): its white play mark and the black time label over it stay as a
// player's would.
const useSt = makeStyles((colors) => ({
  frame: { aspectRatio: 16 / 9, alignItems: "center", justifyContent: "center" },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(255,255,255,0.92)", alignItems: "center", justifyContent: "center", paddingLeft: 3 },
  len: { position: "absolute", right: 8, bottom: 8, color: "#fff", backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, fontSize: 12, fontWeight: "700", overflow: "hidden" },
  title: { color: colors.text, fontSize: 15.5, fontWeight: "700" },
  topic: { color: colors.muted, fontSize: 13 },
}));
