// What signing out takes off the phone (lib/wipe.ts; second review
// 2026-11-12): the person's unsent marks, packs, waiting answers and help
// chat go; what names the phone, and an exam's outboxes, stay. And the
// list itself is held to the source: a new "dx:" key must be put in one
// list or the other, or this fails.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

import AsyncStorage from "@react-native-async-storage/async-storage";

import { pendingKey } from "@/features/school/sheet";
import { LIVE_CHAT_KEY } from "@/features/shared/help";
import { forgetPerson, KEPT, PERSONAL, signOutWarning } from "@/lib/wipe";

const mockDeleted = jest.fn();
let mockThere = true;
jest.mock("expo-file-system", () => ({
  Paths: { cache: "cache" },
  File: class {},
  Directory: class {
    name: string;
    constructor(_parent: unknown, name: string) { this.name = name; }
    get exists() { return mockThere; }
    delete() { mockDeleted(this.name); }
  },
}));

beforeEach(async () => { await AsyncStorage.clear(); mockDeleted.mockClear(); mockThere = true; });

test("signing out removes what the person left, and keeps what is the phone's", async () => {
  const marks = pendingKey("https://kings.danitex.org", 41, 7, 2);
  await AsyncStorage.multiSet([
    [marks, "[]"], ["dx:prep:packs", "[3]"], ["dx:prep:pack:3", "{}"], ["dx:prep:outbox:9", "[]"], [LIVE_CHAT_KEY, "{}"],
    ["dx:reading-size", "18"], ["dx:exam:answers:5", "[]"], ["dx:cache", "{}"], ["danitex.computer-labs.typing-guide.1", "1"],
  ]);
  await forgetPerson();
  expect([...(await AsyncStorage.getAllKeys())].sort()).toEqual(["danitex.computer-labs.typing-guide.1", "dx:cache", "dx:exam:answers:5", "dx:reading-size"]);
  // The reports, receipts and books downloaded with the person's token.
  expect(mockDeleted).toHaveBeenCalledWith("downloads");
});

test("with nothing downloaded there is no folder to delete", async () => {
  mockThere = false;
  await forgetPerson();
  expect(mockDeleted).not.toHaveBeenCalled();
});

test("signing out says first what it would lose", async () => {
  expect(await signOutWarning()).toBeNull();
  await AsyncStorage.setItem(pendingKey("https://kings.danitex.org", 41, 7, 2), "[]");
  expect(await signOutWarning()).toMatch(/one mark sheet have not reached the school/);
  await AsyncStorage.setItem(pendingKey("https://kings.danitex.org", 41, 8, 2), "[]");
  expect(await signOutWarning()).toMatch(/2 mark sheets have not reached the school/);
});

// Every "dx:" key written anywhere in the app is either the person's
// (removed) or kept for a stated reason. The Keychain's keys are not
// AsyncStorage's and are not looked for here (lib/storage.ts adds "dx:"
// only in the web build).
test("every dx: key in the source is on one of the two lists", () => {
  const src = resolve(__dirname, "..");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const at = join(dir, name);
      if (statSync(at).isDirectory()) { if (name !== "__tests__") walk(at); }
      else if (/\.tsx?$/.test(name) && !/schema\.d\.ts$/.test(name)) files.push(at);
    }
  };
  walk(src);
  const unknown: string[] = [];
  for (const f of files) {
    if (f.endsWith(join("lib", "wipe.ts")) || f.endsWith(join("lib", "storage.ts"))) continue;
    for (const m of readFileSync(f, "utf8").matchAll(/["'`](dx:[a-z-]+(?::[a-z-]+)*:?)/g)) {
      const key = m[1];
      const listed = [...PERSONAL, ...KEPT].some((p) => key.startsWith(p) || p.startsWith(key));
      if (!listed) unknown.push(`${f.slice(src.length + 1)}: ${key}`);
    }
  }
  expect(unknown).toEqual([]);
});
