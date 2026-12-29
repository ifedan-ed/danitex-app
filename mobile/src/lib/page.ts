// How wide a page's words and rows go. A phone is narrower than this, so
// nothing changes there; on an iPad, or a folding phone opened out, the
// page stays a column in the middle instead of stretching across.
// Always worked out from the window as it is now, which changes while a
// screen is open (a phone unfolded, two apps side by side).
import { useContext } from "react";
import { useWindowDimensions } from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

export const PAGE_MAX = 720;

/** The page's width, and the room left on each side of it. */
export function pageRoom(screen: number): { width: number; side: number } {
  const width = Math.min(screen, PAGE_MAX);
  return { width, side: Math.floor((screen - width) / 2) };
}

/** What the phone itself covers at each side. The iPhone Duo, closed, puts
 * its clock in a strip 84 points wide down the right side, over the page. */
function useSides(): { left: number; right: number } {
  const insets = useContext(SafeAreaInsetsContext);
  return { left: insets?.left ?? 0, right: insets?.right ?? 0 };
}

/** The window's width less what the phone covers at the sides: what a
 * picture or a drawing sized from the screen has to fit in. */
export function useRoomWidth(): number {
  const { left, right } = useSides();
  return useWindowDimensions().width - left - right;
}

export function usePageRoom() {
  return pageRoom(useRoomWidth());
}

/** For a panel or dialog of its own window, which the page's frame does not
 * reach: its side padding, clear of what the phone covers. */
export function useSidePadding(own = 0): { paddingLeft: number; paddingRight: number } {
  const { left, right } = useSides();
  return { paddingLeft: own + left, paddingRight: own + right };
}
