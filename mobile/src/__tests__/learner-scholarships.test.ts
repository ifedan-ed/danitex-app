// The scholarship screens' rules (features/scholarships), with the
// website's own cases where the rule was copied from it
// (web/src/scholarships/rules.test.ts, web/src/programmes/rules.test.ts).
import {
  ageOn, ageProblem, answered, audienceText, byAward, examWhen, helpURL, listed, missingForRegister, naira, nextStep, programmeFacts, registering, registrationFact, registrationText, scoreText, windowText,
  type RegisterFields,
} from "@/features/scholarships/rules";
import { answeredCount, autoSubmitWait, cleanReference, clockText, endsAtOnThisPhone, secondsLeft, sittingBody, submitWarning } from "@/features/scholarships/sitting";

// As soon as the date of birth is chosen, not after Register
// (web/src/programmes/rules.test.ts has the same cases).
test("a date of birth outside the programme's ages is said at once", () => {
  const now = new Date("2026-11-15T09:00:00Z");
  expect(ageProblem({ min_age: 15, max_age: 19 }, "2014-05-05", now)).toBe("Ages 15 to 19: on this date of birth the candidate is 12.");
  expect(ageProblem({ min_age: 15 }, "2014-05-05", now)).toBe("Aged 15 or over: on this date of birth the candidate is 12.");
  expect(ageProblem({ min_age: 15, max_age: 19 }, "2009-03-14", now)).toBeNull();
  expect(ageProblem({}, "2020-01-01", now)).toBeNull();
});

describe("when the paper may be sat, in Nigerian time", () => {
  const now = new Date("2027-03-01T00:00:00Z");
  test("as the website says it", () => {
    expect(windowText(null, null, now)).toBe("Sit it as soon as your PIN arrives.");
    expect(windowText("2027-03-06T08:00:00Z", null, now)).toBe("Sit it from Saturday 6 March 2027, 09:00 (Nigerian time).");
    expect(windowText("2027-03-06T08:00:00Z", "2027-03-06T12:00:00Z", now)).toMatch(/^Sit it from Saturday 6 March 2027, 09:00 until Saturday 6 March 2027, 13:00/);
    expect(windowText(null, "2027-02-01T12:00:00Z", now)).toMatch(/^The exam closed on/);
  });
  test("a paper exam by its day, an invitation with no dates yet", () => {
    expect(examWhen({ mode: "paper", selection: false, sits_from: "2027-03-06T08:00:00Z" })).toBe("Exam 6 March 2027");
    expect(examWhen({ mode: "online", selection: true })).toBe("Exam date to be announced");
    expect(examWhen({ mode: "online", selection: false }, now)).toBe("Sit it as soon as your PIN arrives");
  });
});

test("scores, prizes, ages and who a programme is for", () => {
  expect(scoreText(null, 100)).toBe("—");
  expect(scoreText(66.67, 100)).toBe("66.67 / 100");
  expect(scoreText(2, 0)).toBe("2");
  expect(scoreText(70.5, 100)).toBe("70.5 / 100");
  expect(naira(25_000_000)).toBe("₦250,000");
  expect(naira(150_050)).toBe("₦1,500.50");
  // 23:30 UTC on 28 February is 1 March in Lagos: the birthday.
  expect(ageOn("2009-03-01", new Date("2027-02-28T23:30:00Z"))).toBe(18);
  expect(ageOn("2009-03-01", new Date("2027-02-28T22:00:00Z"))).toBe(17);
  expect(ageOn("01/03/2009")).toBeNull();
  expect(audienceText(null, null)).toBe("Any level, anywhere in Nigeria");
  expect(audienceText(["Delta", "Rivers"], ["senior_secondary"])).toBe("SSS · Delta, Rivers");
  expect(audienceText(["Abia", "Edo", "Imo", "Ogun", "Oyo"], [])).toBe("Abia, Edo, Imo and 2 more states");
  const facts = programmeFacts({ status: "closed", registration_closes_at: null, states: null, levels: ["primary"], mode: "online", selection: true, sits_from: null, sits_until: null });
  expect(facts).toEqual(["Registration closed", "Primary", "Online on danitex", "By invitation after review", "Exam date to be announced"]);
});

test("what an application may do next", () => {
  const r = { mode: "online" as const, candidate_status: "registered" as const, selection: false, stage: "applied" as const, results_published: false };
  expect(nextStep(r)).toBe("sit");
  // By invitation: only once invited.
  expect(nextStep({ ...r, selection: true })).toBeNull();
  expect(nextStep({ ...r, selection: true, stage: "invited" })).toBe("sit");
  // On paper there is nothing to sit here.
  expect(nextStep({ ...r, mode: "paper" })).toBeNull();
  expect(nextStep({ ...r, candidate_status: "sat" })).toBeNull();
  expect(nextStep({ ...r, candidate_status: "sat", results_published: true })).toBe("result");
  expect(nextStep({ ...r, candidate_status: "disqualified", results_published: true })).toBeNull();
});

test("Help is the help centre on danitex's own address, where a lost PIN goes", () => {
  expect(helpURL("https://danitex.org/")).toBe("https://danitex.org/schools/help");
});

describe("the registration form", () => {
  const p = { form: [{ key: "class", label: "Class", kind: "choice" as const, choices: ["SS2", "SS3"], required: true },
    { key: "why", label: "Why you", kind: "essay" as const, max_words: 5 }], mode: "paper" as const, selection: false,
  centres: [{ id: 1, name: "Lagos centre", state: "Lagos", address: "", full: false }] };
  const full: RegisterFields = { first_name: "Ada", last_name: "Obi", date_of_birth: "2000-01-01", email: "", phone: "0803", school: "Kings", state: "Lagos",
    centre: "1" };
  const now = new Date("2027-01-01T00:00:00Z");
  test("says everything still missing, in the form's order", () => {
    const empty = { ...full, first_name: "", date_of_birth: "", phone: "", centre: "" };
    expect(missingForRegister(p, empty, {}, now)).toEqual(["the first name", "the date of birth", "an email or a phone number", "the centre", "the organisers’ questions"]);
    expect(missingForRegister(p, full, { class: "SS3" }, now)).toEqual([]);
  });
  test("asks nothing more of anyone under 18, and holds an essay to its words", () => {
    // the owner, 2026-11-14: "no parental anything; people go to college at 16".
    const young = { ...full, date_of_birth: "2012-05-01" };
    expect(missingForRegister(p, young, { class: "SS3" }, now)).toEqual([]);
    expect(answered(p.form, { class: "SS3", why: "one two three four five six" })).toBe(false);
    expect(answered(p.form, { class: "SS3", why: "one two three" })).toBe(true);
  });
  test("a centre is asked only for a paper exam open to all", () => {
    expect(missingForRegister({ ...p, selection: true }, { ...full, centre: "" }, { class: "SS3" }, now)).toEqual([]);
    expect(listed(["a", "b", "c"])).toBe("a, b and c");
    expect(listed(["a"])).toBe("a");
  });
});

test("the sitting: the server's clock, the count and the confirmation", () => {
  // The server's deadline, counted by the server's own clock: a phone ten
  // minutes fast still shows the twenty minutes the server will give.
  const deadline = "2027-03-06T08:30:00Z", serverNow = "2027-03-06T08:10:00Z";
  const fast = Date.parse(serverNow) + 10 * 60_000;
  const endsAt = endsAtOnThisPhone(deadline, serverNow, fast);
  expect(secondsLeft(endsAt, fast)).toBe(20 * 60);
  expect(secondsLeft(endsAt, fast + 5 * 60_000)).toBe(15 * 60);
  expect(secondsLeft(endsAt, fast + 60 * 60_000)).toBe(0);
  // A paper cut short by the end of the sitting window has the window's
  // end as its deadline, not started_at plus the paper's minutes.
  expect(secondsLeft(endsAtOnThisPhone("2027-03-06T08:15:00Z", serverNow, fast), fast)).toBe(5 * 60);
  expect(secondsLeft(endsAtOnThisPhone("not a time", serverNow, fast), fast)).toBe(0);
  expect(clockText(20 * 60 + 7)).toBe("20:07");
  expect(clockText(3600 + 62)).toBe("1:01:02");
  expect(answeredCount([{ id: 1 }, { id: 2 }, { id: 3 }], { 1: "A", 2: "  ", 9: "B" })).toBe(1);
  expect(submitWarning(1, 3)).toMatch(/answered 1 of 3/);
  expect(submitWarning(3, 3)).toMatch(/every question/);
  expect(cleanReference(" sch-abcd 2345 ")).toBe("SCH-ABCD2345");
});

test("winners grouped by award, in the API's order", () => {
  const w = (name: string, award: string) => ({ name, award, school: "", state: "" });
  expect(byAward([w("A", "Gold"), w("B", "Gold"), w("C", "Silver")]).map((g) => [g.award, g.winners.length])).toEqual([["Gold", 2], ["Silver", 1]]);
});

test("a sitting's calls carry the sitting key once there is one, and time-up submits back off", () => {
  expect(sittingBody({ reference: "SCH-A", pin: "123456" })).toEqual({ reference: "SCH-A", pin: "123456" });
  expect(sittingBody({ reference: "SCH-A", pin: "123456", sittingKey: "" })).toEqual({ reference: "SCH-A", pin: "123456" });
  expect(sittingBody({ reference: "SCH-A", pin: "123456", sittingKey: "k1" })).toEqual({ reference: "SCH-A", pin: "123456", sitting_key: "k1" });
  expect([0, 1, 2, 3, 4, 5, 6, 7].map(autoSubmitWait)).toEqual([0, 1000, 2000, 4000, 8000, 16000, 30000, 30000]);
});

// A programme's registration closing date (docs/scholarships.md, "When
// registration closes"): shown before it, the form gone from the moment.
describe("when registration closes, in Nigerian time", () => {
  const closes = "2027-01-15T22:59:00Z"; // 23:59 in Lagos
  const before = new Date("2027-01-10T00:00:00Z");
  const after = new Date("2027-01-15T23:00:00Z");
  test("before it: the date, and the form", () => {
    expect(registering("open", closes, before)).toBe(true);
    expect(registrationText("open", closes, before)).toBe("Registration closes on Friday 15 January 2027, 23:59 (Nigerian time).");
    expect(registrationFact("open", closes, before)).toBe("Apply by 15 January 2027");
  });
  test("from it: closed, even before the stored status moves", () => {
    expect(registering("open", closes, after)).toBe(false);
    expect(registrationText("open", closes, after)).toBe("Registration closed on Friday 15 January 2027, 23:59 (Nigerian time).");
    expect(registrationFact("open", closes, after)).toBe("Registration closed");
    const facts = programmeFacts({ status: "open", registration_closes_at: closes, states: null, levels: null, mode: "online", selection: false, sits_from: null, sits_until: null }, after);
    expect(facts[0]).toBe("Registration closed");
  });
  test("with no date: as before; closed by hand before its date names no date", () => {
    expect(registrationText("open", null, before)).toBe("");
    expect(registrationFact("open", null, before)).toBe("Registering now");
    expect(registrationText("closed", closes, before)).toBe("Registration has closed.");
  });
});
