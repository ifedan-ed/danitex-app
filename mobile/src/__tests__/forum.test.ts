// Study groups, invite codes and reports, as the forum's rules say.
import { blockLine, groupAction, inviteCode, reportReady } from "@/features/learn/forum";

test("the one thing a group offers depends on where you stand", () => {
  expect(groupAction({ my_status: "", my_role: "", visibility: "public" })).toBe("join");
  expect(groupAction({ my_status: "", my_role: "", visibility: "private" })).toBe("ask");
  expect(groupAction({ my_status: "requested", my_role: "", visibility: "private" })).toBe("requested");
  expect(groupAction({ my_status: "active", my_role: "member", visibility: "private" })).toBe("leave");
  expect(groupAction({ my_status: "active", my_role: "owner", visibility: "public" })).toBe("owner");
});

test("invite codes as people type them", () => {
  expect(inviteCode("abcd-efgh jk")).toBe("ABCDEFGHJK");
  expect(inviteCode("ABCDEFGH1K")).toBeNull();
  expect(inviteCode("short")).toBeNull();
});

test("a report needs a reason, and a note for something else", () => {
  expect(reportReady(null, "")).toBe(false);
  expect(reportReady("spam", "")).toBe(true);
  expect(reportReady("other", "")).toBe(false);
  expect(reportReady("other", "copied from my book")).toBe(true);
});

test("a blocked person's line in Account says which and since when", () => {
  const now = Date.parse("2026-11-12T12:00:00Z");
  expect(blockLine("patp", "block", "2026-11-12T11:59:40Z", now)).toBe("@patp · blocked just now");
  expect(blockLine("loul", "mute", "2026-11-03T09:00:00Z", now)).toBe("@loul · muted 3 Nov");
  expect(blockLine("loul", "mute", "", now)).toBe("@loul · muted");
});
