// Files for a message from the school's mailbox: chosen with the phone's
// document picker (any kind: the API refuses files that run when opened,
// and says so), and read as base64 for the send, which carries them in its
// JSON body (the API's limit is 3 files and 4 MB, so a whole message is a
// few megabytes at most).
import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";

import type { Picked } from "./mail";

/** The files the person chose; none when they cancel. */
export async function pickMailFiles(): Promise<Picked[]> {
  const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
  if (r.canceled) return [];
  return r.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType || "application/octet-stream", size: a.size ?? 0 }));
}

export async function readBase64(uri: string): Promise<string> {
  if (Platform.OS === "web") {
    // The web build's picker gives a blob: address.
    const blob = await (await fetch(uri)).blob();
    const url: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return url.slice(url.indexOf(",") + 1);
  }
  return new File(uri).base64();
}
