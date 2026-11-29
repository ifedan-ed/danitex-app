// Opening a file the school keeps: a PDF it prints (a report card, an
// invoice, a receipt) or a file of handed-in work. The API wants this
// phone's token, so the file is downloaded with it (expo-file-system, the
// token only to this school's own address: headersFor) into the downloads
// folder in the cache (deleted on signing out), then
// handed to the phone's own viewer and share sheet (expo-sharing): read it,
// print it, send it on WhatsApp. The web build (screenshots and tests)
// opens it in a new tab from the bytes, as a browser would show a PDF.
import { Platform } from "react-native";
import * as Sharing from "expo-sharing";
import { File } from "expo-file-system";

import { ApiError, headersFor, refusal, urlOf } from "@/api/client";
import { downloadsDir } from "@/features/shared/download";

/** Apple's name for a file's type, which its share sheet wants beside the MIME type. */
function uti(mime: string): string | undefined {
  if (mime === "application/pdf") return "com.adobe.pdf";
  if (mime === "image/jpeg") return "public.jpeg";
  if (mime === "image/png") return "public.png";
  return undefined;
}

/** Why the school would not give the file, in its own words: the API
 * answers a refusal as problem+json, and its `detail` is the sentence for
 * the person ("Too many prints. Wait a minute…" on a 429). Only where it
 * gave none is the reason said from the status. */
async function refused(res: Response): Promise<ApiError> {
  const data: unknown = await res.json().catch(() => null);
  const said = (data as { detail?: unknown } | null)?.detail;
  if (typeof said === "string" && said) return new ApiError(res.status, said);
  if (res.status === 503) return new ApiError(503, "The school's printing is not set up yet.");
  return new ApiError(res.status, refusal(data, res.status).message);
}

export async function openFile(path: string, filename: string, mime: string): Promise<void> {
  const url = urlOf(path);
  if (Platform.OS === "web") {
    // The tab is opened at once, inside the tap: a browser blocks a window
    // opened after an await (the download), as a pop-up nobody asked for.
    // The bytes then go into it; a failure closes it again.
    const tab = globalThis.open?.("", "_blank") ?? null;
    try {
      const res = await fetch(url, { headers: headersFor(url) });
      if (!res.ok) throw await refused(res);
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      if (tab) tab.location.href = href;
      else globalThis.open?.(href, "_blank");
    } catch (e) {
      tab?.close();
      throw e;
    }
    return;
  }
  // In the downloads folder, which signing out deletes (lib/wipe.ts): a
  // report card or a receipt must not stay on the phone for the next person.
  const dir = downloadsDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, filename.replace(/[^\w.-]+/g, "-"));
  let file: File;
  try {
    file = await File.downloadFileAsync(url, dest, { headers: headersFor(url), idempotent: true });
  } catch {
    // The download says only that it failed. Asked once more, the API says
    // why (a print limit's 429, printing not set up): its words are shown.
    // No answer at all is the connection.
    const res = await fetch(url, { headers: headersFor(url) }).catch(() => null);
    if (res && !res.ok) throw await refused(res);
    throw new ApiError(0, "The file could not be downloaded. Check your connection and try again.");
  }
  if (!(await Sharing.isAvailableAsync())) throw new ApiError(0, "This phone cannot open the file.");
  await Sharing.shareAsync(file.uri, { mimeType: mime, UTI: uti(mime), dialogTitle: filename });
}

export function openPdf(path: string, filename: string): Promise<void> {
  return openFile(path, filename, "application/pdf");
}
