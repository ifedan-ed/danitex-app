// Home's and More's tiles as the screens use them: tilesFor (dashboard.ts,
// pure) with what only a request can tell, and opening one. Kept apart
// from both screens so neither imports the other.
import { Linking } from "react-native";
import { router } from "expo-router";

import { currentOrigin } from "@/api/client";
import type { SchoolRoles } from "@/lib/roles";
import { tilesFor, type Tile } from "./dashboard";
import { useBoarding } from "@/lib/boarding";
import { useCalendar, useMyClasses } from "./hooks";

/** The view's tiles. A teacher's form classes decide their register tile
 * (none to take, no tile; one, its register); the read is the one the
 * Scores tab makes, so it is cached for it, and nobody else asks it. */
export function useTiles(roles: SchoolRoles): Tile[] {
  const asTeacher = roles.ready && roles.teaches && !roles.office;
  const cal = useCalendar(asTeacher);
  const mine = useMyClasses(asTeacher ? cal.session?.id : undefined, cal.term?.id);
  const boarding = useBoarding();
  return tilesFor(roles, { ...(asTeacher && mine.data ? { formArms: mine.data.form_arms ?? [], sessionId: cal.session?.id } : {}), boarding, schoolBooks: roles.schoolBooks });
}

/** A tile's screen, or its page on the school's website (Tile.web). */
export function openTile(t: Tile) {
  if (t.web) void Linking.openURL(currentOrigin() + t.href);
  else router.push(t.href as never);
}
