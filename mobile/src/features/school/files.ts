// Choosing a file to send the school, and sending it: a photo taken there
// and then, one from the photo library, or a PDF (a scan, a bank slip).
// Shared by Send proof of payment (Fees.tsx) and handing in work
// (Assignments.tsx), which take files the same way. Photos are taken at 0.7
// quality: a phone's camera makes 4 to 6 MB pictures, which are slow on
// mobile data and over the API's 8 MB for some phones; 0.7 keeps
// handwriting readable at a third of the size. Sending one is
// lib/uploadFile.ts (fileForm), as every upload in the apps.
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

export type Picked = { uri: string; name: string; type: string; size?: number | null };
export type PickWay = "camera" | "library" | "pdf";

/** The phone's own picker; null when the person cancels. A refused camera
 * is thrown with the words to show. */
export async function pickFile(way: PickWay, defaultName: string): Promise<Picked | null> {
  if (way === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Allow the camera for danitex School in Settings to take a photo.");
    const r = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (r.canceled || !r.assets[0]) return null;
    const a = r.assets[0];
    return { uri: a.uri, name: `${defaultName}.jpg`, type: a.mimeType || "image/jpeg", size: a.fileSize };
  }
  if (way === "library") {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return null;
    const a = r.assets[0];
    return { uri: a.uri, name: a.fileName || `${defaultName}.jpg`, type: a.mimeType || "image/jpeg", size: a.fileSize };
  }
  const r = await DocumentPicker.getDocumentAsync({ type: ["application/pdf", "image/*"], copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  return { uri: a.uri, name: a.name, type: a.mimeType || "application/pdf", size: a.size };
}
