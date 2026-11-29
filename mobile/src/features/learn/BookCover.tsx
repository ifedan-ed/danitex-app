// A library title's cover (docs/library.md, "The cover"): the cover picture,
// fetched with this phone's token (a title for subscribed schools is not
// public), at the small size for lists. A title without one gets a drawn
// cover in danitex's colours with its title, so a shelf never has a blank.
import { Text, View } from "react-native";
import { Image } from "expo-image";

import type { LibraryTitle } from "@/api/learn";
import { headersFor, urlOf } from "@/api/client";
import { makeStyles } from "@/lib/theme";

export function BookCover({ title, width, size = "thumb" }: { title: LibraryTitle; width: number; size?: "thumb" | "full" }) {
  const st = useSt();
  const ratio = title.cover?.width && title.cover?.height ? title.cover.width / title.cover.height : 2 / 3;
  const height = width / ratio;
  if (title.cover?.version) {
    const uri = urlOf(`/api/v1/library/${encodeURIComponent(title.slug)}/cover/${size}?v=${encodeURIComponent(title.cover.version)}`);
    return (
      <Image source={{ uri, headers: headersFor(uri) }} style={[st.cover, { width, height }]} contentFit="cover" transition={150}
        accessibilityLabel={`Cover of ${title.title}`} cachePolicy="disk" />
    );
  }
  return (
    <View style={[st.cover, st.drawn, { width, height }]} accessibilityLabel={`Cover of ${title.title}`}>
      <View style={st.band} />
      <Text style={[st.title, { fontSize: Math.max(12, width / 8) }]} numberOfLines={4}>{title.title}</Text>
      {title.author ? <Text style={st.author} numberOfLines={2}>{title.author}</Text> : null}
    </View>
  );
}

// The drawn cover is the deep brand ground in both schemes (dark in each),
// so its white title and pale green author line stay as they are.
const useSt = makeStyles((colors) => ({
  cover: { borderRadius: 8, backgroundColor: colors.well, shadowColor: colors.shadow.shadowColor, shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 3 }, elevation: 3 },
  drawn: { backgroundColor: colors.primaryDeep, padding: 10, justifyContent: "flex-end", overflow: "hidden" },
  band: { position: "absolute", top: 14, left: 0, right: 0, height: 4, backgroundColor: colors.gold },
  title: { color: "#fff", fontWeight: "800", lineHeight: undefined },
  author: { color: "#cfe3d9", fontSize: 11, marginTop: 4 },
}));
