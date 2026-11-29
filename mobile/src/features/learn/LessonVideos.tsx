// A lesson's videos near its top: the first one playable right there, with
// the same player as the video screen (VideoPlayer, inline), and any others
// as small cards under it that open the video screen.
//
// Why inline: a lesson is danitex's videos on the topic with notes and
// worked problems (docs/readings.md#videos-in-a-lesson), so the video comes
// first. A "Watch first" heading over a list of cards (2026-11-16, morning)
// still put a screen between the learner and the video; the owner's answer was
// "just show the video". No heading either: the picture says what it is.
//
// Nothing plays until the viewer presses play. The player only asks the API
// for the video's links; on mobile data it starts at the smallest size, as
// the video screen does, so an unwatched video costs next to no data. The
// other videos are drawn cards, fetched only when opened.
import { Text, View } from "react-native";
import { router } from "expo-router";

import type { Video } from "@/api/learn";
import { Icon } from "@/components/Icon";
import { Card } from "@/components/ui";
import { useBrand } from "@/lib/brand";
import { makeStyles } from "@/lib/theme";
import { plainTitle } from "@/features/shared/plainMath";
import { duration } from "./video";
import { VideoPlayer } from "./VideoPlayer";

export function LessonVideos({ videos }: { videos: readonly Video[] }) {
  if (!videos.length) return null;
  const [first, ...rest] = videos;
  return (
    <View style={{ gap: 10 }} testID="lesson-videos">
      <VideoPlayer id={first.id} inline />
      {rest.map((v) => <SmallVideo key={v.id} video={v} />)}
    </View>
  );
}

/** Another of the lesson's videos: a small drawn frame with the play mark,
 * its title and length, one row high so a lesson with three videos still
 * reaches its notes in a screen. */
function SmallVideo({ video }: { video: Video }) {
  const b = useBrand();
  const st = useSt();
  return (
    <Card style={st.row} onPress={() => router.push(`/learn/video/${video.id}`)} testID={`video-${video.id}`}>
      <View style={[st.thumb, { backgroundColor: b.deep }]}>
        {/* White on the brand's deep ground, which is dark in both schemes. */}
        <Icon name="play" size={16} color="#fff" />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.title} numberOfLines={2}>{plainTitle(video.title)}</Text>
        {video.duration_seconds ? <Text style={st.len}>{duration(video.duration_seconds)}</Text> : null}
      </View>
    </Card>
  );
}

const useSt = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 8 },
  thumb: { width: 80, aspectRatio: 16 / 9, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  title: { color: colors.text, fontSize: 15, fontWeight: "700" },
  len: { color: colors.muted, fontSize: 13 },
}));
