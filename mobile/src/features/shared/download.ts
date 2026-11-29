// Saving a file the API serves only to the signed-in person (a library book's
// EPUB or PDF, a tutor's attachment): fetched with this phone's token into
// the app's own files, then handed to the phone's share sheet, where the
// person opens it in a reader, saves it to Files or sends it on. The API's
// files never go through a browser, which would not carry the token.
//
// The name is the one danitex gives it, so "physics-ss2.epub" lands as that.
import { Platform } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

import { api, headersFor, urlOf } from "@/api/client";

/** The one folder every file fetched with the person's token goes into
 * (this file's and features/school/pdf.ts's), so that signing out can
 * delete them all at once (lib/wipe.ts). In the cache, so the phone may
 * also clear it when it is short of room. */
export function downloadsDir(): Directory {
  return new Directory(Paths.cache, "downloads");
}

/** A file name safe on every phone: letters, digits, dot, dash, underscore. */
export function safeName(name: string): string {
  const n = name.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return n || "download";
}

export async function downloadAndShare(path: string, name: string, mimeType?: string): Promise<void> {
  // The client renews a lapsed sign-in before the file is asked for, so the
  // download does not fail on an access token that ran out a moment ago.
  await api.get("/api/v1/auth/me");
  const url = urlOf(path);
  if (Platform.OS === "web") {
    // The web build (screenshots and tests): the browser saves it.
    const res = await fetch(url, { headers: headersFor(url) });
    if (!res.ok) throw new Error(`The file could not be downloaded (${res.status}).`);
    const href = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href, download: safeName(name) });
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
    return;
  }
  const dir = downloadsDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const file = await File.downloadFileAsync(url, new File(dir, safeName(name)), { headers: headersFor(url), idempotent: true });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, mimeType ? { mimeType } : undefined);
}
