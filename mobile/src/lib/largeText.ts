// The phone's text size set large (Android's font size 200%, iOS's larger
// accessibility sizes). Rows and tiles laid out for ordinary text then cut
// their words short ("See r…", "JAMB C…", "Investigat/e"): from here up
// they give the words a line of their own. 1.3, as the School app's tiles
// take it (fix/school-ios, lib/fontScale.tsx oneColumnAt).
import { useWindowDimensions } from "react-native";

export const LARGE_TEXT = 1.3;

/** Whether the phone's text size is large enough to lay rows out apart. */
export function isLargeText(fontScale: number): boolean {
  return fontScale >= LARGE_TEXT;
}

export function useLargeText(): boolean {
  return isLargeText(useWindowDimensions().fontScale);
}

/** The most a control's label in a fixed bar (the tab bar, a player's foot
 * bar, a letter in its circle) grows with the phone's text size: past it
 * the bar cannot hold the word. */
export const BAR_TEXT_SCALE = 1.35;
