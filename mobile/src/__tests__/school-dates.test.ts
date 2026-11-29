// Days as the API takes them and the date picker gives them (lib/dates.ts):
// a picked day never shifts by a time zone, and impossible days are refused.
import { addDays, dateToDay, dayLabel, dayToDate } from "@/lib/dates";

test("a day goes to the picker and back unchanged", () => {
  for (const day of ["2026-01-01", "2026-03-29", "2026-10-25", "2026-12-31", "2028-02-29"]) {
    expect(dateToDay(dayToDate(day)!)).toBe(day);
  }
});

test("only real days are days", () => {
  expect(dayToDate("2026-02-31")).toBeNull();
  expect(dayToDate("30/11/2026")).toBeNull();
  expect(dayToDate("")).toBeNull();
  expect(dayToDate(undefined)).toBeNull();
});

test("labels and steps", () => {
  expect(dayLabel("2026-11-30")).toMatch(/30 Nov 2026/);
  expect(dayLabel("nonsense")).toBe("");
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
});
