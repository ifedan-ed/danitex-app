// Reading text a learner may select part of: the phone's own long press,
// the selection handles and the system menu (Copy, Look Up, Translate,
// Share), within one paragraph at a time. the owner, 2026-12-04: "can't copy
// well" in the apps.
//
// On the phones a selectable block is danitex's own native text view
// (modules/rich-text: a UITextView on the iPhone, a TextView on Android),
// for three reasons React Native's Text and the library used before it
// could not meet together:
// - selecting part of a paragraph on the iPhone (Text there is drawn like
//   a UILabel: Copy of the whole block, no handles);
// - a paragraph with formulas in it is one text, selectable across its
//   formulas, and Copy gives each formula as text ("x²"); before, such a
//   paragraph was a row of separate words and drawn formulas that could
//   not be selected at all;
// - VoiceOver and TalkBack find and open its links as the system's own
//   text views' links, with nothing added (Bluesky's text view had no
//   accessibility, so VoiceOver lost a block's links).
// The web build draws React Native's Text, whose words the browser selects.
//
// The rules for a caller:
// - The block is `<ReadingText selectable>`; every run nested in it (bold,
//   a link, inline code) is a `<ReadingText>` (or a Text) with a style and,
//   for a link, an onPress. On the phones the block reads them as the
//   paragraph's runs (runsOf); they are never drawn as views of their own.
// - A paragraph with formulas is a ReadingParagraph given its runs
//   (components/Markdown.tsx builds them; lib/math/formulaRun.ts makes a
//   formula one).
// - The block is the unit of selection: a selection can't run from one
//   paragraph into the next (each is its own text view).
// - Its width is its parent's, as a paragraph in a column; in a box that
//   shrinks to its words (a chat bubble, a code block scrolling sideways)
//   it is `fit` (modules/rich-text, fitContent).
// - A heading (accessibilityRole "header", or ReadingParagraph's `header`)
//   is a heading to VoiceOver and TalkBack: the text view's own heading
//   trait, so a reader can move from heading to heading. No other
//   accessibility prop reaches the text view: its links are the system's.
//
// Exams: while an exam or a timed test is being sat, nothing may be
// selected, or copying a question out would help cheating. The screen that
// sits one wraps itself in <NoTextSelection>; under it every ReadingText is
// plain React Native Text, unselectable whatever its caller asked
// (useSelectable), and a ReadingParagraph's text view is not selectable. On
// the web build, where any text is selectable unless told otherwise, the
// lock is also a box round the whole screen saying so (user-select: none),
// which reaches the words that are not ReadingText too: a formula's row of
// words, a table's cells, the options.
import { Children, createContext, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, type ReactElement, type ReactNode } from "react";
import { Platform, StyleSheet, Text as RNText, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";

import { RichTextView, type ParagraphStyle, type RichRun, type TextRun } from "../../modules/rich-text";
import { splitTextStyle } from "@/lib/math/textStyle";
import { useColors } from "@/lib/theme";

/** True under <NoTextSelection>: an exam or timed test being sat. */
const Locked = createContext(false);

/** Wraps a screen where text must not be selected or copied: an exam, a
 * mock or a CBT being sat. `on` (default true) lets a screen that is
 * sometimes practice keep one tree; nothing under a lock can lift it. */
export function NoTextSelection({ on = true, children }: { on?: boolean; children: ReactNode }) {
  const outer = useContext(Locked);
  const locked = outer || on;
  const tree = <Locked.Provider value={locked}>{children}</Locked.Provider>;
  if (Platform.OS !== "web") return tree;
  // The web build: a box that takes no room (display: contents) and says
  // user-select: none for everything under it. Always drawn, locked or not,
  // so a screen that turns the lock on or off keeps its tree (and what was
  // typed in it).
  if (locked) addLockCss();
  return <View style={locked ? webLock.on : webLock.off} {...{ dataSet: { textLocked: locked ? "1" : "0" } }}>{tree}</View>;
}

// Made by StyleSheet so the web build writes the prefixed forms too
// (-webkit-user-select for Safari); an inline style writes only user-select.
const webLock = StyleSheet.create({
  on: { display: "contents", userSelect: "none" } as ViewStyle,
  off: { display: "contents" } as ViewStyle,
});

/** The rules a locked web page needs beyond its box, added to the page
 * once, the first time an exam is sat:
 * - everything under the box is user-select: none too. Firefox does not
 *   pass the box's own none down through display: contents (checked in
 *   Chromium, WebKit and Firefox, 2026-12-04);
 * - the answer boxes under it (a written answer, a maths field, code) are
 *   typed in and their own words selected as ever: WebKit passes
 *   user-select: none down into an input, where it can stop typing on an
 *   iPhone's Safari. */
const LOCK_CSS = '[data-text-locked="1"] *{-webkit-user-select:none;user-select:none}'
  + '[data-text-locked="1"] :is(input, textarea, [contenteditable], [contenteditable] *, math-field)'
  + "{-webkit-user-select:text;user-select:text}";

function addLockCss() {
  if (typeof document === "undefined" || document.getElementById("text-lock-css")) return;
  const el = document.createElement("style");
  el.id = "text-lock-css";
  el.textContent = LOCK_CSS;
  document.head.appendChild(el);
}

/** Whether the screen forbids selection (an exam being sat). */
export function useSelectionLocked(): boolean {
  return useContext(Locked);
}

/** What a reading text's `selectable` comes to: true when the caller asks
 * and no exam forbids it; false under an exam (so the web build, whose text
 * is selectable unless told otherwise, refuses it too); otherwise
 * undefined, the platform's own default (not selectable on the phones). */
export function useSelectable(asked: boolean | undefined): boolean | undefined {
  const locked = useContext(Locked);
  if (locked) return false;
  return asked ? true : undefined;
}

/** Whether this build draws reading text with the native text view: the
 * phones, not the web build. */
export const NATIVE_TEXT = Platform.OS === "ios" || Platform.OS === "android";

/** Where a ReadingText draws: danitex's text view (a selectable block on a
 * phone) or React Native's Text (anything else). Pure, so tests hold it. */
export function readingRole(os: string, selectable: boolean | undefined): "block" | "plain" {
  return (os === "ios" || os === "android") && selectable === true ? "block" : "plain";
}

/** React Native Text's own size, for a block given none. */
const DEFAULT_SIZE = 14;

/** A block's style, flattened, as the paragraph's text style (with a font
 * size and colour always set: the text view never draws at a size nobody
 * chose) and the box's style (margins, padding, flex: the view's own).
 * Pure. */
export function blockStyle(style: StyleProp<TextStyle>, colour: string): { text: ParagraphStyle; box: ViewStyle | undefined } {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const { words, box } = splitTextStyle(flat);
  return {
    text: { ...words, fontSize: words.fontSize || DEFAULT_SIZE, color: words.color ?? colour } as ParagraphStyle,
    box,
  };
}

/** A run's style from a React Native text style: the keys the text view
 * draws. The family is the system's, or monospaced for code (the app has no
 * fonts of its own). */
export function runStyle(style: StyleProp<TextStyle>): Omit<TextRun, "text"> {
  const s = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const deco = s.textDecorationLine ?? "";
  const out: Omit<TextRun, "text"> = {};
  if (s.fontSize !== undefined) out.fontSize = s.fontSize;
  if (s.fontWeight !== undefined) out.fontWeight = s.fontWeight;
  if (s.fontStyle !== undefined) out.fontStyle = s.fontStyle;
  if (s.fontFamily && /mono|menlo|courier/i.test(s.fontFamily)) out.monospace = true;
  if (s.color !== undefined) out.color = s.color;
  if (s.backgroundColor !== undefined) out.backgroundColor = s.backgroundColor;
  if (deco.includes("underline")) out.underline = true;
  if (deco.includes("line-through")) out.strike = true;
  if (s.letterSpacing !== undefined) out.letterSpacing = s.letterSpacing;
  return out;
}

/** A block's children as its runs: strings as words in the style around
 * them, each nested <ReadingText> or <Text> adding its own style, and its
 * onPress making its words a link (the link's id is its place in `presses`).
 * Anything else in a block is a mistake in the caller and throws. Pure but
 * for filling `presses`. */
export function runsOf(children: ReactNode, presses: (() => void)[], around: Omit<TextRun, "text"> = {}, link?: string): TextRun[] {
  const out: TextRun[] = [];
  Children.forEach(children, (child) => {
    if (child === null || child === undefined || typeof child === "boolean") return;
    if (typeof child === "string" || typeof child === "number") {
      const text = String(child);
      if (text) out.push({ ...around, text, ...(link ? { link } : {}) });
      return;
    }
    if (isValidElement(child) && (child.type === ReadingText || child.type === RNText)) {
      const props = (child as ReactElement<TextProps>).props;
      let id = link;
      if (props.onPress) {
        id = String(presses.length);
        presses.push(() => props.onPress?.(undefined as never));
      }
      out.push(...runsOf(props.children, presses, { ...around, ...runStyle(props.style) }, id));
      return;
    }
    throw new Error("ReadingText: a selectable block holds only words and nested ReadingText or Text runs");
  });
  return out;
}

/** A selectable paragraph from its runs (words, formulas): danitex's text
 * view. Links are opened by `onLink` with the run's link id. */
export function ReadingParagraph({ runs, style, selectable, header = false, onLink, fit, testID }: {
  runs: readonly RichRun[];
  style: StyleProp<TextStyle>;
  selectable: boolean;
  /** A heading's words: the text view carries the heading trait itself
   * (a wrapping View's role never reaches VoiceOver: the text view is the
   * element it reads). */
  header?: boolean;
  onLink?: (id: string) => void;
  /** Its width from its words (a chat bubble, a code block that scrolls
   * sideways), not its parent's. */
  fit?: boolean;
  testID?: string;
}) {
  const colours = useColors();
  const locked = useContext(Locked);
  // The same objects while the style and the scheme stand, whatever new
  // array a caller writes its style in on each draw, so the native view
  // is not given its paragraph again for nothing.
  const key = JSON.stringify(StyleSheet.flatten(style) ?? null) + colours.text;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by content
  const { text, box } = useMemo(() => blockStyle(style, colours.text), [key]);
  return (
    <RichTextView runs={runs} textStyle={text} style={box} selectable={selectable && !locked} header={header} onLinkPress={onLink}
      fitContent={fit} testID={testID} />
  );
}

/** Text that is selectable when asked (and no exam forbids it); see the top
 * of this file. `fit`: a block whose width is its words' (ReadingParagraph). */
export function ReadingText(props: TextProps & { fit?: boolean }) {
  const locked = useContext(Locked);
  // Under an exam a block is plain Text, whatever was passed.
  const selectable = locked ? false : props.selectable;
  const { fit, ...rest } = props;
  if (readingRole(Platform.OS, selectable) === "plain") return <RNText {...rest} selectable={selectable} />;
  return <ReadingBlock {...rest} fit={fit} />;
}

/** A ReadingText block on a phone: its children read as runs. */
function ReadingBlock({ children, style, testID, fit, accessibilityRole }: TextProps & { fit?: boolean }) {
  // The press handlers change on every draw; the runs only when the words
  // or their styles do, so the native view is given a new paragraph only
  // then. The handlers are read at the moment of a press.
  const presses = useRef<(() => void)[]>([]);
  const now: (() => void)[] = [];
  const built = runsOf(children, now);
  // The handlers of the draw on screen, kept for a press.
  useEffect(() => { presses.current = now; });
  const key = JSON.stringify(built);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by content
  const runs = useMemo(() => built, [key]);
  const onLink = useCallback((id: string) => presses.current[Number(id)]?.(), []);
  return <ReadingParagraph runs={runs} style={style} selectable header={accessibilityRole === "header"} onLink={now.length ? onLink : undefined} fit={fit} testID={testID} />;
}
