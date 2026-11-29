// The web view that runs programs, on a phone: no screen of its own (one
// transparent pixel), holding the page of page.ts. It is on the screen
// only while a programming lab is, as the website fetches a language only
// on its lab's page. CodeHost.web.tsx is the same for the web build.
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { currentOrigin } from "@/api/client";
import { connect, heard } from "./host";
import { runnerPage, type CodeLanguage } from "./page";

export function CodeHost({ lang }: { lang: CodeLanguage }) {
  const view = useRef<WebView>(null);
  const gone = useRef<(() => void) | null>(null);
  // A web view whose process the phone has killed (it does that to save
  // memory) is made again; the client is told its worker went.
  const [life, setLife] = useState(0);
  const origin = currentOrigin();
  const html = useMemo(() => runnerPage(lang, origin), [lang, origin]);
  const leave = () => { gone.current?.(); gone.current = null; };
  useEffect(() => leave, []);
  const died = () => { leave(); setLife((n) => n + 1); };
  return (
    <View style={st.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <WebView key={life} ref={view} originWhitelist={["*"]} javaScriptEnabled
        // The page's address is danitex's own, so the Go interpreter is
        // fetched from the same origin, as on the website.
        source={{ html, baseUrl: origin }}
        onLoadEnd={() => {
          leave();
          gone.current = connect((message) => view.current?.injectJavaScript(`window.danitexCode(${JSON.stringify(message)});true;`));
        }}
        onMessage={(e) => heard(e.nativeEvent.data)}
        onContentProcessDidTerminate={died} onRenderProcessGone={died} />
    </View>
  );
}

const st = StyleSheet.create({
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
