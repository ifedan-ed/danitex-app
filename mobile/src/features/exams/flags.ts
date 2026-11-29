// Flags for review are the student's own notes to come back to; the server
// has no use for them. Kept per attempt on this phone, so a reopened app
// keeps them (the website keeps them in localStorage).
import AsyncStorage from "@react-native-async-storage/async-storage";

const key = (attemptId: number) => `dx:exam:flags:${attemptId}`;

export async function loadFlags(attemptId: number): Promise<Set<number>> {
  try {
    const raw = await AsyncStorage.getItem(key(attemptId));
    const ids: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(ids) ? ids.filter((x): x is number => typeof x === "number") : []);
  } catch {
    return new Set();
  }
}

export function saveFlags(attemptId: number, flags: ReadonlySet<number>): void {
  // Storage refused: the flags last as long as the screen.
  AsyncStorage.setItem(key(attemptId), JSON.stringify([...flags])).catch(() => undefined);
}
