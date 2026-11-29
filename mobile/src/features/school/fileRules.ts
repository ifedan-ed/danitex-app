// What a file sent to the school may be, said before it is sent: the API's
// own limits for handed-in work (POST /school/assignments/{id}/submission/
// files: a PDF or a JPEG, PNG or WebP picture, at most 8 MB, at most 5 to
// one piece of work), so a parent on mobile data is not made to upload
// 9 MB only to be refused. The server checks again by the file's content.
// Pure, so tests hold it.

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_FILES = 5;
const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

/** Why this file cannot go, or null when it can. */
export function fileProblem(f: { type: string; size?: number | null }, alreadyAttached: number): string | null {
  if (alreadyAttached >= MAX_FILES) return `At most ${MAX_FILES} files to one piece of work. Take one off first.`;
  if (!TYPES.includes(f.type.toLowerCase())) return "Send a PDF or a photo (JPEG, PNG or WebP).";
  if (f.size != null && f.size > MAX_FILE_BYTES) return `That file is ${size(f.size)}; the most is 8 MB. Take the photo again or send a smaller PDF.`;
  return null;
}

/** 1.2 MB, 340 KB. */
export function size(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
