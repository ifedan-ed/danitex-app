// The phone-app walkthrough of 2026-11-15: the greeting past Nigerian titles,
// two-column grids that meet both margins, More's website line by view, and
// the newest notice for the view shown.
import { latestNotice, tilesFor, websiteSub } from "@/features/school/dashboard";
import { greeting } from "@/features/prep/progress";
import { columnWidth } from "@/lib/grid";
import { greetingName, isTitle } from "@/lib/names";
import { rolesFrom } from "@/lib/roles";

test("greetingName skips the titles in front of a name", () => {
  expect(greetingName("Mallam Haruna Danladi")).toBe("Haruna");
  expect(greetingName("Alhaja Dr. Kafayat Bello")).toBe("Kafayat");
  expect(greetingName("Engr. Chukwudi Obi")).toBe("Chukwudi");
  expect(greetingName("Chief (Mrs) Ngozi Okafor")).toBe("Ngozi");
  for (const t of ["Alhaji", "Pastor", "Rev", "Prof", "Barr", "Hon", "Mallama", "Evang", "Mrs", "Dr"]) {
    expect(greetingName(`${t} Ada Obi`)).toBe("Ada");
  }
  // Only words in front: a surname that is also a title stays a name.
  expect(greetingName("Grace Elder")).toBe("Grace");
  // Given names that are titles elsewhere are not stripped.
  expect(greetingName("Prince Adewale")).toBe("Prince");
  expect(greetingName("Eze Chinedu")).toBe("Eze");
  expect(isTitle("ENGR.")).toBe(true);
});

test("greetingName greets nobody by an email address or by titles alone", () => {
  expect(greetingName("someone@example.com")).toBe("");
  expect(greetingName("  ")).toBe("");
  expect(greetingName(null)).toBe("");
  expect(greetingName("Chief")).toBe("");
  // Prep's greeting uses the same rules.
  expect(greeting(20, "Pastor Tolu Adeyemi")).toBe("Good evening, Tolu");
  expect(greeting(8, "someone@example.com")).toBe("Good morning");
});

test("two columns and their gap fill the row exactly, never past it", () => {
  for (const [room, gap] of [[358, 12], [788, 12], [343, 10], [1024 - 32, 12]] as const) {
    const w = columnWidth(room, 2, gap);
    expect(w * 2 + gap).toBeLessThanOrEqual(room);
    expect(room - (w * 2 + gap)).toBeLessThan(0.05);
  }
  expect(columnWidth(0, 2, 12)).toBe(0);
  expect(columnWidth(300, 3, 10)).toBeCloseTo(93.33, 2);
});

test("More's website line fits the view", () => {
  expect(websiteSub(rolesFrom(["admin"]))).toMatch(/Setup/);
  expect(websiteSub(rolesFrom(["student"]))).not.toMatch(/Setup|staff/i);
  expect(websiteSub(rolesFrom(["parent"]))).not.toMatch(/Setup|staff/i);
  expect(websiteSub(rolesFrom(["teacher"]))).not.toMatch(/Setup/);
});

test("the office's Enter scores tile is for every class", () => {
  expect(tilesFor(rolesFrom(["admin"])).find((t) => t.key === "scores")?.sub).toMatch(/Every class/);
  expect(tilesFor(rolesFrom(["teacher"])).find((t) => t.key === "scores")?.sub).toMatch(/Your subjects/);
});

test("Latest notice follows the view shown", () => {
  const list = [
    { id: 3, audience: ["staff"] },
    { id: 2, audience: ["parents"] },
    { id: 1, audience: ["students", "parents"] },
  ];
  expect(latestNotice(list, "office")?.id).toBe(3);
  expect(latestNotice(list, "staff")?.id).toBe(3);
  expect(latestNotice(list, "parent")?.id).toBe(2);
  expect(latestNotice(list, "student")?.id).toBe(1);
  expect(latestNotice(list, undefined)?.id).toBe(3);
  expect(latestNotice([{ id: 9, audience: ["staff"] }], "student")).toBeUndefined();
  expect(latestNotice(undefined, "student")).toBeUndefined();
});
