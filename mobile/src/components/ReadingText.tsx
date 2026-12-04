// Reading text a learner may select part of: the phone's own long press,
// the selection handles and the system menu (Copy, Look Up, Translate,
// Share), within one paragraph at a time. the owner, 2026-12-04: "can't copy
// well" in the apps.
//
// Why a component of its own: on the iPhone React Native's Text is drawn
// like a UILabel, and `selectable` there offers only Copy of the whole block
// on a long press, with no handles, so part of a paragraph could never be
// chosen. A selectable block on the iPhone is therefore a UITextView
// (@bsky.app/react-native-uitextview, the Bluesky app's text view; Soloclef's
// app does the same, soloclef_mobile/src/ui/ReadingText.tsx). It keeps React
// Native's layout, nested styled runs and taps on nested runs (links).
// Android keeps React Native's Text: a selectable TextView there already has
// handles and partial selection. The web build selects text natively.
//
// The rules for a caller:
// - The block is `<ReadingText selectable>`; every run nested in it (bold,
//   a link, inline code) is a `<ReadingText>` too. A react-native Text
//   nested inside would become a box in the line on the iPhone, which can't
//   be selected and doesn't wrap with the words.
// - Only words go in a block. A paragraph with a formula in it is drawn as
//   a row of words and drawn formulas (components/Markdown.tsx, Flow) and
//   is not a ReadingText: the formulas stay exactly as they are drawn.
// - The block is the unit of selection: a selection can't run from one
//   paragraph into the next (each is its own text view).
//
// Exams: while an exam or a timed test is being sat, nothing may be
// selected, or copying a question out would help cheating. The screen that
// sits one wraps itself in <NoTextSelection>; under it every ReadingText is
// plain and unselectable whatever its caller asked (useSelectable). On the
// web build, where any text is selectable unless told otherwise, the lock
// is also a box round the whole screen saying so (user-select: none), which
// reaches the words that are not ReadingText too: a formula's row of words,
// a table's cells, the options.
//
// VoiceOver: the library's text view has no accessibility of its own, so a
// link inside a selectable block lost its "link" role and could be neither
// found nor opened. While a screen reader is on (lib/screenReader.ts), every
// ReadingText is React Native's own Text, as before selection came in: the
// links are links again, and only selecting part of a paragraph is given up
// (VoiceOver has its own way of reading and copying text).
//
// Font: a run in the library's text view takes only the style it is given
// (flattened with its block's), never one inherited from a Text around it,
// and the native side reads a missing font size as 0 (systemFontOfSize:0),
// a missing colour as black. So a block's style is completed here (font
// size, line height, colour: blockStyle) before the library sees it, and
// every run and bare string inside it (a soft line break "\n") draws at
// the block's size and colour.
import { UITextView } from "@bsky.app/react-native-uitextview";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Platform, StyleSheet, Text as RNText, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from "react-native";

import { useScreenReader } from "@/lib/screenReader";
import { useColors } from "@/lib/theme";

/** Inside a selectable block's text view on the iPhone (its runs must be
 * text-view runs too). */
const InBlock = createContext(false);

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

/** Where a ReadingText draws on the iPhone: a selectable block, a run inside
 * one, or plain React Native Text (Android, the web, and any phone while a
 * screen reader is on). Pure, so tests hold it. */
export function readingRole(os: string, insideBlock: boolean, selectable: boolean | undefined, screenReader = false): "block" | "run" | "plain" {
  if (os !== "ios" || screenReader) return "plain";
  if (insideBlock) return "run";
  return selectable === true ? "block" : "plain";
}

/** React Native Text's own size on the iPhone, for a block given none. */
const DEFAULT_SIZE = 14;

/** A selectable block's style, flattened, with a font size, a line height
 * and a colour always set (the text view reads a missing one as 0 or
 * black; see the top of this file). What the caller gave is kept; a missing
 * line height is 1.4 times the size, as Markdown's lines of words. Pure. */
export function blockStyle(style: StyleProp<TextStyle>, colour: string): TextStyle {
  const flat = (StyleSheet.flatten(style) ?? {}) as TextStyle;
  const fontSize = flat.fontSize || DEFAULT_SIZE;
  return { ...flat, fontSize, lineHeight: flat.lineHeight || Math.round(fontSize * 1.4), color: flat.color ?? colour };
}

export function ReadingText(props: TextProps) {
  const inside = useContext(InBlock);
  const locked = useContext(Locked);
  const screenReader = useScreenReader();
  const colours = useColors();
  // Under an exam a block never becomes a text view, whatever was passed.
  const selectable = locked ? false : props.selectable;
  const role = readingRole(Platform.OS, inside, selectable, screenReader);
  // Worked out for a block only, and once per style and scheme.
  const style = useMemo(() => (role === "block" ? blockStyle(props.style, colours.text) : undefined), [role, props.style, colours.text]);
  if (role === "plain") return <RNText {...props} selectable={selectable} />;
  // A run takes the block's selection; the library's runs are its own views.
  if (role === "run") return <UITextView {...props} />;
  return (
    <InBlock.Provider value={true}>
      <UITextView uiTextView {...props} style={style} selectable />
    </InBlock.Provider>
  );
}
