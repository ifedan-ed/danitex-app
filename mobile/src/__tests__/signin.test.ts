// The sign-in's pure parts: what each answer means for the screen, which
// way in comes first, phone numbers, and reading a computer's QR link.
import { channelOf, firstPhoneWords, joinPhoneChoices, phoneChoices, deviceLabel, firstWay, otherWays, otherWayWords, sendsAtOnce, sentWords, internationalNumber, looksLikeNumber, qrIdFrom, screenFor, wentBy } from "@/lib/signin";

test("a number's first choice is the API's first phone way only; a second waits for the code screen; nothing where codes don't go to phones", () => {
  // Signing in: the account's methods, in the API's order.
  expect(phoneChoices(["sms_code", "whatsapp_code", "password"])).toEqual(["sms_code"]);
  expect(phoneChoices(["whatsapp_code", "password"])).toEqual(["whatsapp_code"]);
  expect(phoneChoices(["password", "email_code"])).toEqual([]);
  // A new account: the address's settings, in their order.
  expect(joinPhoneChoices({ phone: true, phone_channels: ["sms", "whatsapp"] })).toEqual(["sms_code", "whatsapp_code"]);
  expect(joinPhoneChoices({ phone: true, phone_channels: ["whatsapp"] })).toEqual(["whatsapp_code"]);
  expect(joinPhoneChoices({ phone: true, phone_channels: ["sms"] })).toEqual(["sms_code"]);
  expect(joinPhoneChoices({ phone: false, phone_channels: ["whatsapp"] })).toEqual([]);
  expect(joinPhoneChoices(null)).toEqual([]);
  expect(phoneChoices(["sms_code", "whatsapp_code"]).map((w) => firstPhoneWords[w])).toEqual(["Text me a code"]);
  expect(phoneChoices(["whatsapp_code"]).map((w) => firstPhoneWords[w])).toEqual(["Send a code to my WhatsApp"]);
});

test("a sign-in with nothing to choose sends its code at once", () => {
  expect(sendsAtOnce(["whatsapp_code"], true)).toBe(true);
  expect(sendsAtOnce(["whatsapp_code", "password"], true)).toBe(false);
  expect(sendsAtOnce(["whatsapp_code", "passkey"], true)).toBe(false);
  expect(sendsAtOnce(["whatsapp_code", "passkey"], false)).toBe(true);
  // Two channels are a choice: the first is a button.
  expect(sendsAtOnce(["sms_code", "whatsapp_code"], true)).toBe(false);
});

test("an app sign-in must come with a refresh token", () => {
  expect(screenFor({ status: "signed_in", token: { access_token: "a", refresh_token: "r", expires_in: 900, token_type: "Bearer" } } as never))
    .toEqual({ name: "done", tokens: { access: "a", refresh: "r" } });
  // Without one the app could not stay signed in: said, never kept.
  expect(() => screenFor({ status: "signed_in", token: { access_token: "a", expires_in: 900, token_type: "Bearer" } } as never)).toThrow(/didn't finish/);
});

test("each status has its screen", () => {
  expect(screenFor({ status: "started", methods: ["password"] } as never)).toEqual({ name: "choose", methods: ["password"] });
  expect(screenFor({ status: "code_sent" } as never)).toEqual({ name: "code" });
  expect(screenFor({ status: "second_step", methods: ["totp"] } as never)).toEqual({ name: "second", methods: ["totp"] });
  expect(screenFor({ status: "setup_second_step" } as never)).toEqual({ name: "setup" });
  expect(screenFor({ status: "details_needed" } as never)).toEqual({ name: "details" });
});

test("a password first, then a code, then a passkey", () => {
  expect(firstWay(["email_code", "password", "passkey"], true)).toBe("password");
  expect(firstWay(["email_code", "passkey"], true)).toBe("email_code");
  // The API's first phone way.
  expect(firstWay(["sms_code", "whatsapp_code"], true)).toBe("sms_code");
  expect(firstWay(["whatsapp_code"], true)).toBe("whatsapp_code");
  expect(firstWay(["passkey"], true)).toBe("passkey");
  // A passkey on a phone that has none to offer is not a way in.
  expect(firstWay(["passkey"], false)).toBeNull();
});

test("numbers as Nigerians dial them, and with a country code", () => {
  expect(internationalNumber("0803 000 0123", "NG")).toBe("+2348030000123");
  expect(internationalNumber("+44 7911 123456", "NG")).toBe("+447911123456");
  expect(internationalNumber("0803", "NG")).toBeNull();
  expect(looksLikeNumber("08030000123")).toBe(true);
  expect(looksLikeNumber("ada@example.com")).toBe(false);
});

test("the device names the app and the phone", () => {
  expect(deviceLabel("danitex Prep", "ios")).toBe("danitex Prep on iPhone");
  expect(deviceLabel("danitex School", "android")).toBe("danitex School on Android");
});

test("a QR sign-in link is read only for the address signed in to", () => {
  const id = "Q".repeat(43);
  expect(qrIdFrom(`https://kings.danitex.org/qr/${id}`, "https://kings.danitex.org")).toBe(id);
  expect(qrIdFrom(`https://queens.danitex.org/qr/${id}`, "https://kings.danitex.org")).toBeNull();
  expect(qrIdFrom("https://evil.example/qr/x", "https://kings.danitex.org")).toBeNull();
  expect(qrIdFrom(`https://kings.danitex.org/qr/short`, "https://kings.danitex.org")).toBeNull();
});

test("the code screen follows the ways the API returns", () => {
  // Only what the API lists is offered, and a second phone way only once a
  // code went to the phone.
  expect(otherWays(["password", "sms_code", "whatsapp_code", "passkey"], "whatsapp_code")).toEqual(["sms_code"]);
  expect(otherWays(["sms_code", "whatsapp_code"], "sms_code")).toEqual(["whatsapp_code"]);
  expect(otherWays(["sms_code", "whatsapp_code"], null)).toEqual(["sms_code"]);
  expect(otherWays(["email_code", "sms_code", "whatsapp_code"], "email_code")).toEqual(["sms_code"]);
  // WhatsApp alone: nothing else to offer once a code went.
  expect(otherWays(["whatsapp_code"], "whatsapp_code")).toEqual([]);
  expect(otherWayWords("sms_code")).toBe("Get it by text message instead");
  expect(otherWayWords("whatsapp_code")).toBe("Get it on WhatsApp instead");
  expect(sentWords("whatsapp_code", "+2348030000123")).toBe("We sent a code to your WhatsApp, +2348030000123.");
  expect(sentWords("sms_code", "+2348030000123")).toBe("We've sent a code to +2348030000123 by text message.");
  expect(channelOf("whatsapp_code")).toBe("whatsapp");
  expect(channelOf("sms_code")).toBe("sms");
  // The answer's channel is where the code went.
  expect(wentBy("whatsapp_code", "sms")).toBe("sms_code");
  expect(wentBy("whatsapp_code", "whatsapp")).toBe("whatsapp_code");
  expect(wentBy("sms_code", undefined)).toBe("sms_code");
  expect(wentBy("email_code", "sms")).toBe("email_code");
});

