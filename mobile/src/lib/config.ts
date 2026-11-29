// Which app this is and where it finds danitex, read once from the build's
// own configuration (app.config.ts `extra`). Nothing else in the code looks
// at the bundle id or guesses an address.
import Constants from "expo-constants";

export type Variant = "prep" | "school";

type Extra = { variant: Variant; tagline: string; platformHost: string; baseDomain: string; origin: string; prepScheme: string };

const extra = (Constants.expoConfig?.extra ?? {}) as Partial<Extra>;

function required<K extends keyof Extra>(key: K): Extra[K] {
  const v = extra[key];
  if (v === undefined || v === "") throw new Error(`app.config.ts extra.${key} is missing`);
  return v as Extra[K];
}

export const VARIANT: Variant = required("variant");
export const TAGLINE: string = required("tagline");
/** danitex's own app address, where Prep signs in. */
export const PLATFORM_HOST: string = required("platformHost");
/** The domain every school's address is under (kings.danitex.org). */
export const BASE_DOMAIN: string = required("baseDomain");
const ORIGIN_PATTERN: string = required("origin");
/** danitex Prep's URL scheme (danitex-prep): how danitex School hands a
 * platform sign-in QR code on to Prep (lib/links.ts). */
export const PREP_SCHEME: string = required("prepScheme");

/** The origin requests to an address go to: https://kings.danitex.org in
 * every real build; the local screenshot build's pattern adds its port. */
export function originOf(host: string): string {
  return ORIGIN_PATTERN.replace("{host}", host.toLowerCase());
}

/** The app's display name. */
export const APP_NAME = VARIANT === "prep" ? "danitex Prep" : "danitex School";
