// One video on its own screen: the player with its Quality, Speed and
// Captions rows. The player itself (fresh signed links, low data on mobile
// data, captions, the play mark, landscape full screen) is
// features/learn/VideoPlayer.tsx, which a lesson also shows inline.
import { useLocalSearchParams } from "expo-router";

import { Screen } from "@/components/Screen";
import { VideoPlayer } from "@/features/learn/VideoPlayer";

export default function VideoPage() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  return (
    <Screen title="Video">
      <VideoPlayer id={id} />
    </Screen>
  );
}
