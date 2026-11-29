// YouTubePlayer for the app's web build: the same privacy-enhanced player,
// as a plain frame (there is no web view on the web).
import { createElement } from "react";

import { youTubeEmbedUrl } from "./embeds";

export function YouTubePlayer({ id }: { id: string }) {
  return createElement("iframe", {
    src: youTubeEmbedUrl(id), title: "YouTube video", referrerPolicy: "strict-origin-when-cross-origin",
    allow: "encrypted-media; picture-in-picture; fullscreen", allowFullScreen: true, style: { border: 0, width: "100%", height: "100%" },
  });
}
