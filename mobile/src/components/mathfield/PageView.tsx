// The web view a maths field's page (page.ts) runs in, on a phone.
// PageView.web.tsx is the same for the web build of the app.
//
// Everything that would show the web view's own surface is switched off:
// it is transparent (no white rectangle before the page draws, and none in
// a dark theme), it never scrolls, bounces, zooms or shows a scroll bar,
// and it is as tall as the page says (MathField.tsx). The page's text is
// not zoomed by Android's text size: the theme's font size already follows
// the phone's setting, as the app's own text does.
import { useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { type StyleProp, type ViewStyle } from "react-native";
import { WebView } from "react-native-webview";

import { scriptFor, type ToPage } from "./bridge";

export type PageHandle = { send: (m: ToPage) => void };

export function PageView({ html, onMessage, onGone, style, ref }: {
  html: string;
  onMessage: (data: string) => void;
  // The phone killed the web view's process (to save memory): the caller
  // makes it again.
  onGone: () => void;
  style?: StyleProp<ViewStyle>;
  ref?: Ref<PageHandle>;
}) {
  const view = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({ send: (m) => view.current?.injectJavaScript(scriptFor(m)) }), []);
  // One object per page: a new one each render (the field re-renders with
  // every key) could have the web view load its page again.
  const source = useMemo(() => ({ html }), [html]);
  return (
    <WebView ref={view} originWhitelist={["*"]} source={source}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onContentProcessDidTerminate={onGone} onRenderProcessGone={onGone}
      style={[{ backgroundColor: "transparent" }, style]} containerStyle={{ backgroundColor: "transparent" }}
      scrollEnabled={false} bounces={false} overScrollMode="never" nestedScrollEnabled={false}
      showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
      automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
      setBuiltInZoomControls={false} textZoom={100} allowsLinkPreview={false}
      // An array, never a string: the web view's native spec types this prop
      // as an array, and Android's view manager crashed casting "none"
      // (ClassCastException in RNCWebViewManagerDelegate, the whole app
      // closed whenever the calculator opened; found on a cloud emulator
      // 2026-11-21). iOS reads the same array.
      dataDetectorTypes={["none"]}
      // The page focuses its field when told to (a new line, a key): iOS
      // otherwise allows that only from a tap. No keyboard comes up either
      // way (page.ts), and no bar above one.
      keyboardDisplayRequiresUserAction={false} hideKeyboardAccessoryView />
  );
}
