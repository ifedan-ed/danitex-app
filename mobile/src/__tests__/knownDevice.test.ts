// The known-device token kept per address (lib/knownDevice.ts;
// docs/signin.md "Wrong tries").
import * as SecureStore from "expo-secure-store";

import { keepKnownDevice, knownDevice, knownDeviceKey } from "@/lib/knownDevice";

describe("known device", () => {
  it("keys each address with only the characters SecureStore takes", () => {
    expect(knownDeviceKey("https://kings.danitex.org")).toBe("known_device_https___kings.danitex.org");
    expect(knownDeviceKey("https://a:8080/x")).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("keeps the token a sign-in answered, per address, and keeps it when none comes", async () => {
    expect(await knownDevice("https://danitex.org")).toBeUndefined();
    await keepKnownDevice("https://danitex.org", "kd1.abc.def");
    await keepKnownDevice("https://danitex.org", undefined);
    expect(await knownDevice("https://danitex.org")).toBe("kd1.abc.def");
    expect(await knownDevice("https://kings.danitex.org")).toBeUndefined();
  });

  it("never stops a sign-in when the store fails", async () => {
    const get = jest.spyOn(SecureStore, "getItemAsync").mockRejectedValueOnce(new Error("locked keychain"));
    await expect(knownDevice("https://danitex.org")).resolves.toBeUndefined();
    get.mockRestore();
    const set = jest.spyOn(SecureStore, "setItemAsync").mockRejectedValueOnce(new Error("full"));
    await expect(keepKnownDevice("https://danitex.org", "kd1.x.y")).resolves.toBeUndefined();
    set.mockRestore();
  });
});
