// Choosing a picture for the tutor and sending it ahead of the question, as
// the website does (web/src/tutor/TutorAttach.tsx): it is uploaded as it is
// chosen, so a picture that is too big, or not a picture, is said at once
// rather than when the learner presses Send. One per question.
//
// The photo comes from the camera or the photo library (expo-image-picker),
// as JPEG at 0.7 quality: a phone photo of a page is several MB as taken,
// and a learner on a data bundle pays for every one; the words on a page
// stay readable at 0.7. The picker also turns an iPhone's HEIC into JPEG.
import { useCallback, useState } from "react";
import * as ImagePicker from "expo-image-picker";

import { request } from "@/api/client";
import { fileForm } from "@/lib/uploadFile";
import { pictureType, refusal, type Chosen, type TutorAttachment } from "./tutorAttach";

export type Pending = { attachment: TutorAttachment; preview: string };

async function choose(from: "camera" | "library"): Promise<Chosen | null> {
  const ask = from === "camera" ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
  const perm = await ask();
  if (!perm.granted) throw new Error(from === "camera"
    ? "danitex may not use the camera. Allow it in Settings to photograph a question."
    : "danitex may not open your photos. Allow it in Settings to attach one.");
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.7, exif: false };
  const r = from === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const name = a.fileName || `photo.${(a.mimeType ?? "image/jpeg").split("/")[1] ?? "jpg"}`;
  return { uri: a.uri, name, type: a.mimeType ?? pictureType({ name }) ?? "image/jpeg", size: a.fileSize ?? 1 };
}

/** `conversation` gives the conversation's id, making it first when the
 * screen is a new one (Ask the tutor about this): a picture can be the
 * first thing sent. */
export function useTutorPicture(conversation: () => Promise<number>, maxBytes: number) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const attach = useCallback(async (from: "camera" | "library") => {
    setProblem(null);
    let c: Chosen | null;
    try { c = await choose(from); } catch (e) { setProblem((e as Error).message); return; }
    if (!c) return;
    const no = refusal(c, maxBytes);
    if (no) { setProblem(no); return; }
    setBusy(true);
    try {
      // The attachment routes are the API's own (not in its OpenAPI
      // document: a multipart upload and a raw file), so the path is written
      // here, once.
      const id = await conversation();
      const attachment = await request<TutorAttachment>({ method: "POST", path: `/api/v1/tutor/conversations/${id}/attachments`, form: await fileForm(c) });
      setPending({ attachment, preview: c.uri });
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }, [conversation, maxBytes]);

  const remove = useCallback(async () => {
    const id = pending?.attachment.id;
    setPending(null);
    setProblem(null);
    // Off the question either way; the server deletes the file too.
    if (id) await request({ method: "DELETE", path: `/api/v1/tutor/attachments/${id}` }).catch(() => {});
  }, [pending]);

  return { pending, busy, problem, attach, remove, sent: () => setPending(null) };
}
