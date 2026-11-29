// Passkeys in the app (react-native-passkey, a native module, so in a store
// or development build; the web build has none). The server's WebAuthn
// options go to the phone's own passkey sheet as they are (both sides speak
// WebAuthn's JSON, base64url), and the answer goes back to the same
// /auth/signin/passkey/finish the website uses. PedsHub's app does the same.
//
// The phone must trust that this app and danitex.org (SIGNIN_PASSKEY_DOMAIN,
// the relying party) belong together: on iPhone, app.config.ts's
// associatedDomains and danitex.org's /.well-known/apple-app-site-association;
// on Android, danitex.org's /.well-known/assetlinks.json naming the app's
// signing certificate, and the API taking the app's origin
// (SIGNIN_PASSKEY_APP_ORIGINS; docs/signin.md, Passkeys in the apps).
import { Platform } from "react-native";
import { Passkey } from "react-native-passkey";

/** Whether this phone can use a passkey at all (never on the web build). */
export function passkeysSupported(): boolean {
  if (Platform.OS === "web") return false;
  try { return Passkey.isSupported(); } catch { return false; }
}

/** The phone's passkey sheet for the server's request options; the answer as JSON for the server. */
export async function askPasskey(options: unknown): Promise<unknown> {
  const o = options as { publicKey?: unknown };
  return Passkey.get((o?.publicKey ?? options) as never);
}

/** The phone's passkey sheet making a new passkey (Account › Sign-in & security). */
export async function makePasskey(options: unknown): Promise<unknown> {
  const o = options as { publicKey?: unknown };
  return Passkey.create((o?.publicKey ?? options) as never);
}
