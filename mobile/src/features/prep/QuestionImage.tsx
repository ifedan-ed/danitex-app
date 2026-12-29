// A question's picture (its stem's, its explanation's, a passage's), from
// the bank's key through the API, which redirects to a short-lived signed
// address (docs/question-bank.md, "Pictures for learners"). Its room is held
// from the stored size before it loads, so nothing below it jumps; a picture
// that cannot be had is left out quietly, never a broken-image box, as on
// the website (web/src/prep/QuestionImage.tsx).
//
// The app asks for the "phone" size (at most 720 by 1280, docs/images.md,
// Sizes): as sharp as the screen shows it, about half the bytes of the
// display size a computer gets, which matters on a learner's data plan. The
// box is still held from the upload's own size, which keeps its shape.
//
// A tap opens the picture across the whole screen, as the website's Zoom
// does (web/src/ui/Zoom.tsx): a graph's scale or a diagram's labels are
// often too small to read in the question's column. It opens in the app's
// one ZoomView, as a lesson's pictures do.
//
// The picture sits on `paper`, white in both schemes, as the website's
// --paper: a scan or a drawing with a transparent ground has dark ink that
// would vanish on a dark card.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";

import type { ImageSize } from "@/api/prep";
import { headersFor, urlOf } from "@/api/client";
import { ZoomView } from "@/features/learn/ZoomView";
import { usePageRoom } from "@/lib/page";
import { gutter, useColors } from "@/lib/theme";

export function questionImageUrl(key: string): string {
  return urlOf(`/api/v1/qbank/images/${key.split("/").map(encodeURIComponent).join("/")}?size=phone`);
}

/** The box a picture is drawn in: its own shape, as wide as the screen
 * allows, no taller than `maxHeight`. Pure, for the tests. */
export function pictureBox(size: ImageSize | null | undefined, room: number, maxHeight = 360): { width: number; height: number } {
  if (!size || !(size.width > 0) || !(size.height > 0)) return { width: room, height: Math.round(room * 0.6) };
  const ratio = size.width / size.height;
  const width = Math.min(size.width / 2, room, maxHeight * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}

export function QuestionImage({ imageKey, size, alt, inset = gutter * 2 + 28 }: { imageKey: string | null | undefined; size?: ImageSize | null; alt: string; inset?: number }) {
  const { width } = usePageRoom();
  const colors = useColors();
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  if (!imageKey || failed) return null;
  const uri = questionImageUrl(imageKey);
  const box = pictureBox(size, Math.max(120, width - inset));
  return (
    <View style={{ alignItems: "center", marginVertical: 6 }}>
      <Pressable onPress={() => setZoomed(true)} accessibilityRole="imagebutton"
        accessibilityLabel={`Open ${alt.charAt(0).toLowerCase()}${alt.slice(1)}`} testID="question-image">
        <Image source={{ uri, headers: headersFor(uri) }} style={{ width: box.width, height: box.height, borderRadius: 8, backgroundColor: colors.paper }}
          contentFit="contain" transition={120} accessibilityLabel={alt} onError={() => setFailed(true)} />
      </Pressable>
      <ZoomView zoom={zoomed ? { uri, alt, headers: headersFor(uri) } : null} onClose={() => setZoomed(false)} />
    </View>
  );
}

