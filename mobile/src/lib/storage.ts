// Where the app keeps its sign-in: the Keychain / Keystore on phones
// (expo-secure-store), localStorage on the web build (screenshots and tests
// only; no store build is a web page).
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const web = Platform.OS === "web";

export async function load(key: string): Promise<string | null> {
  if (web) {
    try { return globalThis.localStorage?.getItem(`dx:${key}`) ?? null; } catch { return null; }
  }
  return SecureStore.getItemAsync(key);
}

export async function save(key: string, value: string): Promise<void> {
  if (web) {
    try { globalThis.localStorage?.setItem(`dx:${key}`, value); } catch { /* private mode */ }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

export async function remove(key: string): Promise<void> {
  if (web) {
    try { globalThis.localStorage?.removeItem(`dx:${key}`); } catch { /* nothing kept */ }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
