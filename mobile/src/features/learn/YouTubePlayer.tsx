// YouTube's privacy-enhanced player (youtube-nocookie.com) in a web view,
// on a phone. The page is danitex's own (baseUrl is the app's address), so
// YouTube is sent danitex as the referrer, which its player needs to play;
// the frame holds only the embed address built from the id. It is mounted
// only once the reader asks for it (ForumMedia's YouTubeEmbed), never
// starts by itself, and plays inline.
//
// The web view holds this one page and nothing else (security review
// 2026-11-21): the player links out (its title, the channel, "Watch on
// YouTube", the end screen), and an iPhone loads a link that asks for a
// new window in the same web view unless the app says otherwise
// (react-native-webview's createWebViewWithConfiguration). Before, a tap
// on the title turned the player into youtube.com, and from there any
// site, inside the app with no address bar. Now such a link opens in the
// in-app browser sheet, as every other outside link does (lib/links.ts);
// what the YouTube frame loads inside itself stays in it.
import { useRef } from "react";
import * as WebBrowser from "expo-web-browser";
import { WebView } from "react-native-webview";

import { currentOrigin } from "@/api/client";
import { youTubeEmbedUrl } from "./embeds";

export function playerPage(id: string): string {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head>` +
    `<body><iframe src="${youTubeEmbedUrl(id)}?playsinline=1" title="YouTube video" referrerpolicy="strict-origin-when-cross-origin" ` +
    `allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;
}

/** What the player's web view does with a navigation: "load" its own page
 * (the first load, at the app's address or about:blank) and whatever the
 * YouTube frame loads inside itself; "open" a web link the page itself
 * would go to, in the browser sheet; "block" anything else (intent:,
 * javascript:, file:, the app's own schemes). */
export function playerDecision(url: string, topFrame: boolean, origin: string, loaded: boolean): "load" | "open" | "block" {
  if (!topFrame) return "load";
  const own = url === "about:blank" || url === origin || url === `${origin}/`;
  if (!loaded && own) return "load";
  return /^https?:\/\//i.test(url) ? "open" : "block";
}

function openOutside(url: string): void {
  if (/^https?:\/\//i.test(url)) WebBrowser.openBrowserAsync(url).catch(() => {});
}

export function YouTubePlayer({ id }: { id: string }) {
  const origin = currentOrigin();
  // The first load is the page itself; after it, a top-frame load is a link.
  const loaded = useRef(false);
  return (
    <WebView source={{ html: playerPage(id), baseUrl: origin }} originWhitelist={["https://*", "about:blank"]}
      allowsInlineMediaPlayback mediaPlaybackRequiresUserAction allowsFullscreenVideo javaScriptEnabled
      allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
      onLoadEnd={() => { loaded.current = true; }}
      onShouldStartLoadWithRequest={(req) => {
        // isTopFrame is given on both platforms; a missing one is taken as
        // the page itself, the stricter reading.
        const what = playerDecision(req.url, req.isTopFrame !== false, origin, loaded.current);
        if (what === "open") openOutside(req.url);
        return what === "load";
      }}
      onOpenWindow={(e) => openOutside(e.nativeEvent.targetUrl)}
      style={{ flex: 1, backgroundColor: "#000" }} testID={`youtube-player-${id}`} />
  );
}
