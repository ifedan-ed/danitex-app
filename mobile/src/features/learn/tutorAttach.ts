// A picture a learner attaches to a question for the tutor (docs/tutor.md,
// "Attachments"), on the phone's side: what may be sent, its size in words,
// and why one cannot be, in the server's own words (web/src/tutor/attach.ts).
// Pure, so tests hold it. The check that counts is the server's (it reads
// the file's first bytes); this one spares a learner on a data bundle from
// sending 20 MB to be told no.
import type { components } from "@/api/schema";

export type TutorAttachment = components["schemas"]["TutorAttachmentOut"];

export const pictureTypes = ["image/png", "image/jpeg", "image/webp"];

/** A picture the phone handed over: its file, name, type and size. */
export type Chosen = { uri: string; name: string; type: string; size: number };

/** The type from what the picker says, else from the name (some phones give
 * none, and a HEIC photo is converted to JPEG by the picker: see pickPicture). */
export function pictureType(file: { name: string; type?: string | null }): string | null {
  const t = (file.type ?? "").split(";")[0].trim().toLowerCase();
  if (pictureTypes.includes(t)) return t;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : ext === "webp" ? "image/webp" : null;
}

/** A file's size as a person reads it, as the server writes it. */
export function sizeText(bytes: number): string {
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

/** Why this picture cannot be attached, or null when it can. */
export function refusal(file: { name: string; type?: string | null; size: number }, maxBytes: number): string | null {
  if (file.size === 0) return "That file is empty";
  if (maxBytes > 0 && file.size > maxBytes) return `That picture is larger than the ${Math.round(maxBytes / (1 << 20))} MB this server takes`;
  if (!pictureType(file)) return "The tutor takes a picture (PNG, JPEG or WebP)";
  return null;
}
