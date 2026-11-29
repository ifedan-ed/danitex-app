// SAT-style practice's layout rules (features/prep/sat.ts), as the website's.
import { bandText, breakLeft, chosenSections, domainLine, gridInClean, mockLink, moduleLabel, plan } from "@/features/prep/sat";

test("a typed answer as the SAT's box takes it", () => {
  expect(gridInClean("3.5")).toBe("3.5");
  expect(gridInClean("−7/2")).toBe("-7/2");
  expect(gridInClean("1/2/3")).toBe("1/23");
  expect(gridInClean("1.2.3")).toBe("1.23");
  expect(gridInClean("4-5")).toBe("45");
  expect(gridInClean("123456789")).toBe("12345");
  expect(gridInClean("-123456789")).toBe("-12345");
  expect(gridInClean("x = 4")).toBe("4");
});

test("bands, modules and the way on from a mock", () => {
  expect(bandText({ low: 520, high: 580 })).toBe("520–580");
  expect(moduleLabel("rw", 2)).toBe("Reading and Writing · Module 2 of 2");
  expect(mockLink({ id: 4, state: "finished" })).toEqual({ to: "/prep/sat/4/result", label: "See result" });
  expect(mockLink({ id: 4, state: "break" }).label).toBe("Back from the break");
  expect(mockLink({ id: 4, state: "module" })).toEqual({ to: "/prep/sat/4", label: "Carry on" });
});

test("the break's time by the server's clock", () => {
  const ends = new Date(Date.UTC(2026, 10, 11, 10, 10)).toISOString();
  expect(breakLeft({ break_ends_at: ends }, Date.UTC(2026, 10, 11, 10, 5))).toBe(300);
  expect(breakLeft({ break_ends_at: ends }, Date.UTC(2026, 10, 11, 10, 20))).toBe(0);
  expect(breakLeft({ break_ends_at: null }, 0)).toBe(0);
});

test("what a test sits: sections, questions and minutes", () => {
  const setup = { sections: [
    { section: "rw" as const, name: "Reading and Writing", full_questions: 27, short_questions: 7, minutes: 32 },
    { section: "math" as const, name: "Math", full_questions: 22, short_questions: 6, minutes: 35 },
  ] };
  expect(chosenSections("both")).toEqual(["rw", "math"]);
  expect(plan(setup, ["math"], "full")).toEqual([{ name: "Math", questions: 22, minutes: 35 }]);
  // A short test's time in proportion, rounded up: 32 × 7 / 27 = 8.3 → 9.
  expect(plan(setup, ["rw", "math"], "short")).toEqual([{ name: "Reading and Writing", questions: 7, minutes: 9 }, { name: "Math", questions: 6, minutes: 10 }]);
});

test("a domain says what it has", () => {
  expect(domainLine({ available: { total: 0, easy: 0, medium: 0, hard: 0 } })).toBe("No questions yet");
  expect(domainLine({ available: { total: 1, easy: 1, medium: 0, hard: 0 } })).toBe("1 question · easy 1, medium 0, hard 0");
});
