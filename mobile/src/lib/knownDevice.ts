// The known-device token (docs/signin.md, "Wrong tries"): the server's
// proof that this phone signed in to an account before, answered as
// `known_device` at every sign-in and sent back with the next `start`,
// `join` and `reset`. With it, wrong passwords and codes typed on this
// phone count apart from a stranger's, so somebody guessing elsewhere
// cannot lock the owner out here. The server signs it and it names no
// account (only keyed hashes the server alone can check), so it is kept
// like the sign-in, in the Keychain / Keystore, one per address signed in
// to, and signing out keeps it: the next sign-in here is still a known
// device's. A phone without one (a first sign-in, or an app from before
// this) simply counts as a new device.
import { load, save } from "./storage";

/** The storage key for an address's token. SecureStore takes only
 * letters, digits, ".", "-" and "_" in a key. */
export function knownDeviceKey(origin: string): string {
  return "known_device_" + origin.replace(/[^A-Za-z0-9._-]/g, "_");
}

/** The token kept for origin, or undefined (none, or the store can't say:
 * never a reason to stop a sign-in). */
export async function knownDevice(origin: string): Promise<string | undefined> {
  try {
    return (await load(knownDeviceKey(origin))) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the token a sign-in answered; nothing when it answered none. */
export async function keepKnownDevice(origin: string, token: string | undefined): Promise<void> {
  if (!token) return;
  try {
    await save(knownDeviceKey(origin), token);
  } catch {
    // Not kept: the next sign-in here counts as a new device's, no worse.
  }
}
