// Even columns that meet both margins. A width in percent plus a fixed gap
// never adds up to the row (two 47.8% tiles and a 12pt gap fall short of the
// right margin on a tablet, and differ a few points on each phone), so the
// tile width is worked out from the row's own measured width instead.
import { useState } from "react";
import { useWindowDimensions, type LayoutChangeEvent } from "react-native";

/** The width of one of `columns` items across `room` points with `gap`
 * between them. Rounded down to a hundredth, so rounding never pushes the
 * last item onto the next line. */
export function columnWidth(room: number, columns: number, gap: number): number {
  if (room <= 0 || columns < 1) return 0;
  return Math.floor(((room - gap * (columns - 1)) / columns) * 100) / 100;
}

/** Item width for a wrapping row with `padding` either side: measured from
 * the row once laid out, the window's width until then, so the first frame
 * is already near right. Put onLayout on the row itself. */
export function useColumns(columns: number, gap: number, padding: number) {
  const { width: screen } = useWindowDimensions();
  const [row, setRow] = useState<number | undefined>(undefined);
  return {
    onLayout: (e: LayoutChangeEvent) => setRow(e.nativeEvent.layout.width),
    itemWidth: columnWidth((row ?? screen) - 2 * padding, columns, gap),
  };
}
