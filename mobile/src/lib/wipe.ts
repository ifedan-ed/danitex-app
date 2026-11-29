// What a person leaves on the phone, taken off it when they sign out or
// the server ends their sign-in (second review 2026-11-12, the "Other" low
// about the phone apps; docs/mobile-apps.md, "Signing out"). The cached
// screens go in app/_layout.tsx; this is the rest:
//
// - marks a teacher typed that the school has not had yet (dx:marks:),
// - question packs kept for offline practice, with the answers waiting to
//   be sent for them (dx:prep:),
// - the key and reference of a chat with support (dx:help-live-chat),
// - the conversation with Ike (dx:help-ask): one person's questions,
// - where each library chapter was being listened to (dx:listen:): what
//   someone reads is theirs,
// - the places in videos last sent from this phone (dx:video-places), for
//   the same reason,
// - files downloaded with the person's token: report cards, invoices,
//   receipts, handed-in work, library books (the downloads folder).
//
// The next person to sign in on the phone must find none of it. Unsent
// marks are lost by signing out, so the person is told first when there
// are any (signOutWarning); keeping them for a later sign-in would leave
// one teacher's marks to be sent under another's name.
//
// Kept on purpose, because they name the phone or how it is used and not
// the person: the reading size, the listening speed, the typing guide's
// and the CBT tour's "seen" flags, the Body atlas's theme, night reading
// (dx:night), the exam device key. An exam's outboxes (dx:exam:) also
// stay: each is tied to one attempt, which only its own student can open,
// and a candidate signed out in the middle of a paper must find their
// unsent answers when they sign back in.
//
// A new key that holds something of the person's must be added to
// PERSONAL; the test in __tests__/wipe.test.ts reads the source for every
// "dx:" key and fails for one that is in neither list.
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { downloadsDir } from "@/features/shared/download";
import { forgetPlaces } from "@/features/learn/videoPlaces";

/** Prefixes of the AsyncStorage keys that are one person's. */
export const PERSONAL = ["dx:marks:", "dx:prep:", "dx:help-live-chat", "dx:help-ask", "dx:listen:", "dx:video-places"] as const;

/** Prefixes of the keys that stay through a sign-out, each for the reason above. */
export const KEPT = ["dx:reading-size", "dx:listen-rate", "dx:exam:", "dx:cache", "dx:atlas-theme", "dx:cbt-tour-seen", "dx:night"] as const;

export async function forgetPerson(): Promise<void> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => PERSONAL.some((p) => k.startsWith(p)));
  if (keys.length) await AsyncStorage.multiRemove(keys);
  // The video places are held in memory as well, for a quick start.
  forgetPlaces();
  // The web build (screenshots and tests) saves files through the browser
  // and keeps none itself.
  if (Platform.OS === "web") return;
  const dir = downloadsDir();
  if (dir.exists) dir.delete();
}

/** What signing out now would lose, in words for the person, or null when
 * nothing waits: mark sheets with marks the school has not had (they are
 * sent as soon as there is a connection, so this is a teacher with no
 * signal). Asked before signing out, so the loss is chosen and not found. */
export async function signOutWarning(): Promise<string | null> {
  const sheets = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith("dx:marks:")).length;
  if (!sheets) return null;
  return `Marks on ${sheets === 1 ? "one mark sheet" : `${sheets} mark sheets`} have not reached the school yet. Signing out deletes them from this phone. To keep them, open the sheet with a connection first and wait for Saved.`;
}
