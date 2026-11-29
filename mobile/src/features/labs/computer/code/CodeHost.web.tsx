// CodeHost for the web build of the app (the screenshots and hand checks
// are made from it): the same page (page.ts) in a frame, where the phone
// has a web view. The frame has the app's own origin, so the two talk by
// calling each other directly.
import { useEffect, useMemo, useRef } from "react";

import { currentOrigin } from "@/api/client";
import { connect, heard, type ToPage } from "./host";
import { runnerPage, type CodeLanguage } from "./page";

type PageWindow = Window & { danitexCode: (message: ToPage) => void; ReactNativeWebView: { postMessage: (data: string) => void } };

export function CodeHost({ lang }: { lang: CodeLanguage }) {
  const gone = useRef<(() => void) | null>(null);
  const origin = currentOrigin();
  const html = useMemo(() => runnerPage(lang, origin), [lang, origin]);
  useEffect(() => () => { gone.current?.(); gone.current = null; }, []);
  return (
    <iframe srcDoc={html} title={`danitex ${lang}`} aria-hidden tabIndex={-1}
      style={{ position: "absolute", width: 1, height: 1, opacity: 0, border: 0, pointerEvents: "none" }}
      onLoad={(e) => {
        const page = e.currentTarget.contentWindow as PageWindow;
        page.ReactNativeWebView = { postMessage: heard };
        gone.current?.();
        gone.current = connect((message) => page.danitexCode(message));
      }} />
  );
}
