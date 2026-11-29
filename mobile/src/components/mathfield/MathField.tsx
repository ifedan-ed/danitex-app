// A maths field: what is typed shows as maths as it is typed (a fraction
// stacks, a power rises), the way the website's calculator lines do. The
// editor is MathLive (MIT), the website's, running in a web view (React
// Native has no maths editor), carried inside the app (bundle.ts) so it
// works offline and costs no data.
//
// So that it looks like the app's own input and not a web page in a box:
// - the box (border, radius, the focus and error colours) is a native view,
//   drawn as the app's other inputs are, and the page inside is
//   transparent and holds only the maths, in the app's text colour, size
//   and the brand's colour for the caret (page.ts);
// - the web view is exactly as tall as the maths (a fraction makes the line
//   taller) and never scrolls inside;
// - until the page is ready, the value is drawn natively in its place (the
//   app's MathText), and the web view is invisible, so nothing blank or
//   white is ever shown; MathWarm, below, makes that moment short;
// - no keyboard slides up: the caller shows its own maths keys while the
//   field has the focus (onFocus hands it the field to type into), as the
//   phone's keyboard would have come up.
import { useEffect, useMemo, useRef, useState } from "react";
import { PixelRatio, View, type StyleProp, type ViewStyle } from "react-native";

import { MathText } from "@/components/MathText";
import { useBrand } from "@/lib/brand";
import { makeStyles, useColors, useScheme } from "@/lib/theme";
import { FieldBridge, type FieldCommand } from "./bridge";
import { HINT, mathPage, type MathTheme, type PageOptions } from "./page";
import { PageView, type PageHandle } from "./PageView";

/** What the app's keys type into a focused field. */
export type MathFieldHandle = {
  type: (text: string) => void;
  insert: (latex: string) => void;
  command: (name: FieldCommand) => void;
  focus: () => void;
  blur: () => void;
};

// One plain line of maths at the app's input size (MathLive's line box).
const LINE = 32;
const BORDER = 1;

/** The look a field's page is given: the app's tokens and the brand's colour,
 * for the scheme on screen. The page is transparent and sits on the app's
 * own input ground (the native box below), so it takes the scheme's text
 * colours and color-scheme rather than a white paper ground: maths typed
 * into a field is the person's own input, not a picture. A scheme change
 * makes a new page (pageFor's key), and the web view loads it. */
export function useMathTheme(): MathTheme {
  const b = useBrand();
  const c = useColors();
  const scheme = useScheme();
  // The phone's text size setting, as the app's own text follows it.
  const scale = PixelRatio.getFontScale();
  return useMemo(() => ({ text: c.text, muted: c.muted, placeholder: c.subtle, primary: b.primary, selection: b.soft, fontSize: Math.round(16 * scale), scheme }),
    [c, b.primary, b.soft, scale, scheme]);
}

// The page for a look, made once: it is a megabyte of text, and every
// field with the same look (and the warm-up view) is given the same one.
const pages = new Map<string, string>();
function pageFor(theme: MathTheme, options: PageOptions): string {
  const key = JSON.stringify([theme, options]);
  let html = pages.get(key);
  if (html === undefined) {
    html = mathPage(theme, options);
    pages.set(key, html);
  }
  return html;
}

export function MathField({ latex, label, placeholder = "", bad = false, dim = false, shortcuts, autoFocus = false,
  onChange, onFocus, onBlur, onEnter, style, testID }: {
  // The LaTeX to show. The same LaTeX handed back after onChange changes
  // nothing (the bridge remembers it), so a caller can pass its value on
  // every render; a different one (a slider moved) replaces what is shown.
  latex: string;
  label: string;
  // LaTeX too, shown as maths while the field is empty.
  placeholder?: string;
  bad?: boolean;
  // Drawn muted (a hidden graph line).
  dim?: boolean;
  shortcuts: Record<string, string>;
  autoFocus?: boolean;
  onChange: (latex: string) => void;
  onFocus?: (field: MathFieldHandle) => void;
  onBlur?: () => void;
  onEnter?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const b = useBrand();
  const colors = useColors();
  const st = useSt();
  const theme = useMathTheme();
  const html = pageFor(theme, { shortcuts });
  const page = useRef<PageHandle>(null);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState(LINE);
  const [focused, setFocused] = useState(false);
  // A web view whose process the phone killed is made again (its key).
  const [life, setLife] = useState(0);
  // The latest handlers, for the bridge made once.
  const now = useRef({ onChange, onFocus, onBlur, onEnter });
  useEffect(() => { now.current = { onChange, onFocus, onBlur, onEnter }; });
  const focusedRef = useRef(false);
  // Made in an effect (it holds the handlers, which only run later, on the
  // page's messages); every use below is in an effect or a handler.
  const bridge = useRef<FieldBridge | null>(null);

  // Stable, so a caller holding it (the keys) keeps one target.
  const handle = useMemo<MathFieldHandle>(() => ({
    type: (text) => bridge.current?.say({ t: "type", text }),
    insert: (l) => bridge.current?.say({ t: "insert", latex: l }),
    command: (name) => bridge.current?.say({ t: "command", name }),
    focus: () => bridge.current?.say({ t: "focus" }),
    blur: () => bridge.current?.say({ t: "blur" }),
  }), []);
  useEffect(() => {
    bridge.current = new FieldBridge((m) => page.current?.send(m), {
      shown: () => setReady(true),
      input: (l) => now.current.onChange(l),
      focus: () => { focusedRef.current = true; setFocused(true); now.current.onFocus?.(handle); },
      blur: () => { focusedRef.current = false; setFocused(false); now.current.onBlur?.(); },
      enter: () => now.current.onEnter?.(),
      height: setHeight,
    });
    // A field taken away while typed in (another mode, the line removed)
    // says so, or its keys would stay up with nothing to type into.
    return () => {
      bridge.current = null;
      if (focusedRef.current) now.current.onBlur?.();
    };
  }, [handle]);
  // The value and labels on every change; the bridge sends only what differs.
  useEffect(() => {
    bridge.current?.show(latex);
    bridge.current?.label(label, placeholder, dim);
  }, [latex, label, placeholder, dim, life]);
  useEffect(() => {
    if (autoFocus) bridge.current?.say({ t: "focus" });
  }, [autoFocus, life]);

  const gone = () => {
    bridge.current?.reset();
    setReady(false);
    if (focusedRef.current) { focusedRef.current = false; setFocused(false); now.current.onBlur?.(); }
    setLife((n) => n + 1);
  };

  // A new look (the phone turned dark at sunset, say) is a new page, and the
  // web view loads it empty: the field starts again as after `gone`, so its
  // value is sent to the new page. Without this the bridge still took the
  // old page's value as shown and the line stayed blank.
  const shownHtml = useRef(html);
  useEffect(() => {
    if (shownHtml.current === html) return;
    shownHtml.current = html;
    // `gone` is made anew each render and reads only refs and setters.
    gone();
  }, [html]);

  const edge = bad ? colors.danger : focused ? b.primary : colors.border;
  return (
    <View style={[st.box, { borderColor: edge, height: height + BORDER * 2 }, style]} testID={testID}
      accessible={!ready} accessibilityLabel={ready ? undefined : label}>
      {ready ? null : (
        // The value as maths, natively, until the page can show it.
        <View style={st.preview} pointerEvents="none">
          {latex || placeholder ? (
            <MathText text={`\\(${latex || placeholder}\\)`} style={[st.previewText, dim && { color: colors.muted }, !latex && { color: colors.subtle, opacity: HINT }]} />
          ) : null}
        </View>
      )}
      <PageView key={life} ref={page} html={html} onMessage={(d) => bridge.current?.heard(d)} onGone={gone}
        style={{ height, opacity: ready ? 1 : 0 }} />
    </View>
  );
}

/** A web view with a maths page in it and nothing on screen, for the
 * first field to start fast: the web view itself (the slowest part, the
 * first time in the app's life) and MathLive are started here ahead of
 * time. Mount it where a field is likely soon: the calculator mounts it
 * on first opening when graphing is offered (features/calc/lazy.tsx). */
export function MathWarm({ shortcuts }: { shortcuts: Record<string, string> }) {
  const html = pageFor(useMathTheme(), { shortcuts });
  const st = useSt();
  return (
    <View style={st.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <PageView html={html} onMessage={noop} onGone={noop} style={{ height: 1, width: 1 }} />
    </View>
  );
}
const noop = () => {};

const useSt = makeStyles((colors) => ({
  box: { borderWidth: BORDER, borderRadius: 10, overflow: "hidden", justifyContent: "center", backgroundColor: "transparent" },
  preview: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, paddingHorizontal: 10, justifyContent: "center" },
  previewText: { color: colors.text, fontSize: 16 },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
}));
