// A file on the phone, put into a multipart body for the API: every upload
// in the apps (a picture for the tutor, a spoken question, a forum picture,
// a proof of payment, handed-in work, scholarship documents) builds its
// form here, so there is one way of doing it to get right.
//
// Why not React Native's own `{ uri, name, type }` part: since SDK 57 Expo
// replaces the global fetch with expo/fetch (expo/src/winter/runtime.native.ts),
// and its FormData encoder does not read a file from a `uri`
// (expo/src/winter/fetch/convertFormData.ts: "`uri` is not supported for
// React Native's FormData"). It throws "Unsupported FormDataPart
// implementation" before anything is sent, which the apps showed as "No
// connection" (the owner's iPhone, 2026-11-27: the tutor's photo and
// microphone). What the encoder does take is an object with a `name`, a
// `type` and a `bytes()` that gives the file's contents, the shape of
// expo-file-system's own File. The part below is that shape, with the name
// and type we chose rather than the File's (the cache file's random name,
// a type guessed from its extension), because the API keeps and shows the
// name (an assignment's files, a scholarship's documents) and the speech
// model reads the format from it. The part keeps its `uri` too, so React
// Native's own fetch (EXPO_PUBLIC_USE_RN_FETCH=1) would still send it.
//
// The bytes are read when the request is sent, not when the form is built:
// one copy of the file in memory, and none at all for a form that is never
// sent. A file that cannot be read fails the request with expo-file-system's
// own error, which the client reports and turns into "Couldn't send the
// file" (api/client.ts, sendFailure).
import { Platform } from "react-native";
import { File } from "expo-file-system";

/** A file chosen on the phone: its address there, and the name and type to
 * send it with. The pickers' results (school/files.ts Picked, tutorAttach
 * Chosen) are this with a size. */
export type LocalFile = { uri: string; name: string; type: string };

/** The part expo/fetch's FormData encoder reads: name and type for the
 * part's headers, bytes() for its body. */
export type FilePart = LocalFile & { bytes: () => Promise<Uint8Array> };

/** The native part for one file (exported for the tests, which run it
 * through Expo's real encoder). */
export function filePart(f: LocalFile): FilePart {
  return {
    uri: f.uri,
    name: f.name,
    type: f.type,
    bytes: () => new File(f.uri).bytes(),
  };
}

/** A multipart body with the file as `field` (the API's uploads all take
 * `file`). On the web build the pickers give a blob: address, and the
 * browser's FormData takes the Blob itself. */
export async function fileForm(f: LocalFile, field = "file"): Promise<FormData> {
  const form = new FormData();
  if (Platform.OS === "web") {
    form.append(field, await (await fetch(f.uri)).blob(), f.name);
  } else {
    // Not a Blob by type, but a value expo/fetch's FormData encoder takes.
    form.append(field, filePart(f) as unknown as Blob);
  }
  return form;
}
