// PageView for the web build of the app (screenshots and hand checks are
// made from it): the same page in a frame. A srcdoc frame shares the app's
// origin, so the two call each other directly, as CodeHost.web.tsx does:
// the page posts through its frame element, the app calls the page's
// window.danitexMath.
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";

import type { ToPage } from "./bridge";
import type { PageHandle } from "./PageView";

type PageWindow = Window & { danitexMath?: (m: ToPage) => void };
type Frame = HTMLIFrameElement & { danitexHear?: (data: string) => void };

// What the phone's web view provides the page, made from the frame: set in
// the page itself, so it is there before the page's own script runs.
const standIn = "<script>window.ReactNativeWebView={postMessage:function(d){window.frameElement.danitexHear(d)}};</script>";

export function PageView({ html, onMessage, style, ref }: {
  html: string;
  onMessage: (data: string) => void;
  onGone: () => void;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<PageHandle>;
}) {
  const frame = useRef<Frame | null>(null);
  const heard = useRef(onMessage);
  useEffect(() => { heard.current = onMessage; });
  const doc = useMemo(() => html.replace("<body>", `<body>${standIn}`), [html]);
  useImperativeHandle(ref, () => ({ send: (m) => (frame.current?.contentWindow as PageWindow | null)?.danitexMath?.(m) }), []);
  const flat = StyleSheet.flatten(style) ?? {};
  return (
    <iframe srcDoc={doc} title="Maths" tabIndex={-1}
      ref={(el: Frame | null) => {
        frame.current = el;
        if (el) el.danitexHear = (d) => heard.current(d);
      }}
      style={{ border: 0, background: "transparent", display: "block", width: Number(flat.width) || "100%",
        height: Number(flat.height) || 32, opacity: Number(flat.opacity ?? 1) }} />
  );
}
