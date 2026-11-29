// Stretches of a drawn text that are shown differently and can be pressed:
// a reader's highlights in a library chapter, the sentence being read
// aloud, the words being selected (features/learn/marking.ts makes them;
// components/MathText.tsx draws them).
//
// MathText draws a text as nested <Text> runs. A stretch is a range of
// characters of the text those runs spell (parse.ts, drawnText), so it
// says nothing about lines or views and survives any change to the layout.
// To draw them a run is cut into pieces: at every place a stretch begins or
// ends, and at every `cut` (the starts of sentences, or of words while a
// selection is being made), so each piece can answer a press with where it
// is. Pure, so the tests hold it.
import type { TextStyle } from "react-native";

export type Stretch = {
  start: number;
  end: number;
  style: TextStyle;
  /** A highlight's id: its pieces answer a tap with it. */
  id?: number;
  /** For tests and for `watch`: "mark-12", "said", "pick". */
  name?: string;
};

export type Marks = {
  /** Where this text's first character is in the text the stretches count in. */
  base: number;
  /** In reading order of their starts; a later one is drawn over an earlier. */
  stretches: readonly Stretch[];
  /** Offsets at which a run is cut, ascending. */
  cuts: readonly number[];
  /** A tap on a piece: where it starts, and the highlight it is in, if any.
   * Only a highlight's pieces answer unless `pressAll`. */
  onPress?: (at: number, id: number | undefined) => void;
  pressAll?: boolean;
  onLongPress?: (at: number) => void;
  /** The stretch whose block reports where it is on the screen when it
   * comes to hold it (the sentence being read aloud, to keep it in view). */
  watch?: string;
  onWatched?: (pageY: number, height: number) => void;
};

export type Piece = { s: string; at: number; style?: TextStyle; id?: number; name?: string };

/** The first index of a sorted list that is not below n. */
function lowerBound(list: readonly number[], n: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid] < n) lo = mid + 1; else hi = mid;
  }
  return lo;
}

/** A run of text starting at offset `at`, cut into its pieces. */
export function pieces(at: number, s: string, stretches: readonly Stretch[], cuts: readonly number[]): Piece[] {
  const end = at + s.length;
  const edges = new Set<number>([at, end]);
  for (const x of stretches) {
    if (x.start > at && x.start < end) edges.add(x.start);
    if (x.end > at && x.end < end) edges.add(x.end);
  }
  for (let i = lowerBound(cuts, at + 1); i < cuts.length && cuts[i] < end; i++) edges.add(cuts[i]);
  const order = [...edges].sort((a, b) => a - b);
  const out: Piece[] = [];
  for (let i = 0; i + 1 < order.length; i++) {
    const from = order[i];
    const to = order[i + 1];
    const piece: Piece = { s: s.slice(from - at, to - at), at: from };
    for (const x of stretches) {
      if (x.start >= to || x.end <= from) continue;
      piece.style = piece.style ? { ...piece.style, ...x.style } : x.style;
      if (x.id !== undefined) piece.id = x.id;
      if (x.name) piece.name = x.name;
    }
    out.push(piece);
  }
  return out;
}

/** The stretches that touch [from, to). */
export function touching(stretches: readonly Stretch[], from: number, to: number): Stretch[] {
  return stretches.filter((x) => x.start < to && x.end > from);
}

/** Whether two lists of stretches would draw the same: a block is drawn
 * again only when its own stretches differ, not whenever any does. */
export function sameStretches(a: readonly Stretch[] | undefined, b: readonly Stretch[] | undefined): boolean {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  return a.every((x, i) => {
    const y = b[i];
    if (x.start !== y.start || x.end !== y.end || x.id !== y.id || x.name !== y.name) return false;
    const keys = Object.keys(x.style) as (keyof TextStyle)[];
    return keys.length === Object.keys(y.style).length && keys.every((k) => x.style[k] === y.style[k]);
  });
}
