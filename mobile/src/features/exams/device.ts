// The key an exam attempt is bound to on this phone (X-Exam-Device; the
// website's web/src/exams/device.ts). Made once and kept in the Keychain /
// Keystore with the sign-in, so closing the app or restarting the phone
// carries on the same attempt, and the app counts as one device: the same
// student opening the exam in the phone's browser is another device and is
// refused, as a second computer would be (docs/exams.md, "Another device").
// It is not a credential by itself: every call also needs the person's
// token, and the server keeps only its hash. Signing out keeps it: it names
// the phone, not the person.
import * as Crypto from "expo-crypto";

import { load, save } from "@/lib/storage";

const KEY = "exam-device";
let known: Promise<string> | null = null;

function fresh(): string {
  return Array.from(Crypto.getRandomBytes(24), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** This phone's key: read once, then answered from memory. */
export function deviceKey(): Promise<string> {
  return (known ??= (async () => {
    const kept = await load(KEY);
    if (kept && kept.length >= 16 && kept.length <= 200) return kept;
    const made = fresh();
    await save(KEY, made);
    return made;
  })());
}

/** For tests: forget the key held in memory. */
export function forgetDeviceKey(): void {
  known = null;
}
