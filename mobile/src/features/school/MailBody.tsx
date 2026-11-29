// A message's HTML on the phone: the API's sanitised HTML in a web view
// that runs no JavaScript, reads no files, keeps no cookies or storage and
// follows no link itself. The page's own Content-Security-Policy
// (mailPage) decides what may load; a tapped link opens outside the app
// (mailDecision). The web build has MailBody.web.tsx, a sandboxed frame.
import { useRef } from "react";
import { Linking } from "react-native";
import { WebView } from "react-native-webview";

import { currentOrigin } from "@/api/client";
import { useColors } from "@/lib/theme";
import { mailDecision, mailPage } from "./mail";

export function MailBody({ html, images }: { html: string; images: boolean }) {
  const origin = currentOrigin();
  const c = useColors();
  // The first load is the message itself; anything after it is a link.
  const loaded = useRef(false);
  return (
    <WebView
      testID="mail-body"
      // The school's address as the page's base, so the API's relative
      // picture addresses (/api/v1/webmail/files/...) load from it.
      source={{ html: mailPage(html, { origin, images }), baseUrl: origin }}
      originWhitelist={[origin, "about:blank"]}
      javaScriptEnabled={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      allowFileAccessFromFileURLs={false}
      allowUniversalAccessFromFileURLs={false}
      thirdPartyCookiesEnabled={false}
      sharedCookiesEnabled={false}
      incognito
      mixedContentMode="never"
      setSupportMultipleWindows={false}
      javaScriptCanOpenWindowsAutomatically={false}
      onLoadEnd={() => { loaded.current = true; }}
      onShouldStartLoadWithRequest={(req) => {
        const what = mailDecision(req.url, origin, loaded.current);
        if (what === "open") Linking.openURL(req.url).catch(() => {});
        return what === "load";
      }}
      // A letter stays on white paper in dark mode too (mailPage): senders
      // colour their own text for a white page.
      style={{ flex: 1, backgroundColor: c.paper }}
    />
  );
}
