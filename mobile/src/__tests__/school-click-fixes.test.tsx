// What the School app's click-through of 2026-11-20 found, each kept
// fixed: the report card's days present, returned work closed to changes,
// a register's reason, the roll call's first house, the subject work is
// posted for, and a flagged question still flagged in the grid when it is
// the one in hand; and plain text keeping its container's padding.
import { render, screen } from "@testing-library/react-native";

import { ApiError } from "@/api/client";
import { subjectParam, subjectsFrom } from "@/features/school/assignmentSubjects";
import { submissionEditable } from "@/features/school/Assignments";
import { defaultHouse } from "@/features/school/Gate";
import { needsReason } from "@/features/school/RegisterScreen";
import { attended } from "@/features/school/Results";
import { QuestionGrid } from "@/features/sitting/parts";
import { MathText } from "@/components/MathText";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({}) }));

test("days present on the report card count the late days, as the PDF does", () => {
  expect(attended({ present: 62, late: 2 })).toBe(64);
});

test("only work not yet handed in shows as a form; marked and returned work does not", () => {
  expect(submissionEditable("none")).toBe(true);
  expect(submissionEditable("draft")).toBe(true);
  expect(submissionEditable("handed_in")).toBe(false);
  expect(submissionEditable("marked")).toBe(false);
  expect(submissionEditable("returned")).toBe(false);
});

test("a register save the API refuses for want of a reason asks for one", () => {
  expect(needsReason(new ApiError(422, "These results are approved; give a reason for the change"))).toBe(true);
  expect(needsReason(new ApiError(422, "date: not a school day"))).toBe(false);
  expect(needsReason(new ApiError(403, "give a reason"))).toBe(false);
  expect(needsReason(new Error("give a reason"))).toBe(false);
});

test("the roll call opens on the person's own house, or the only one", () => {
  const houses = [{ id: 1, masters: [{ user_id: 9 }] }, { id: 2, masters: [{ user_id: 16 }] }];
  expect(defaultHouse(houses, 16)).toBe(2);
  expect(defaultHouse(houses, 3)).toBeNull();
  expect(defaultHouse(houses, undefined)).toBeNull();
  expect(defaultHouse([{ id: 5, masters: null }], 3)).toBe(5);
});

test("the subjects a teacher posts for go through the route and back", () => {
  const list = [{ id: 12, name: "Mathematics" }, { id: 15, name: "Further Mathematics" }];
  expect(subjectsFrom(subjectParam(list))).toEqual(list);
  // A comma in a name cannot split it in two.
  expect(subjectsFrom(subjectParam([{ id: 3, name: "Arts, Crafts" }]))).toEqual([{ id: 3, name: "Arts  Crafts" }]);
  expect(subjectsFrom(undefined)).toEqual([]);
  expect(subjectsFrom("x:Maths,7:")).toEqual([]);
});

test("a flagged question shows its flag in the grid even when it is the one in hand", async () => {
  await render(<QuestionGrid visible onClose={() => {}} current={0} onGo={() => {}} summary="1 of 2 answered"
    cells={[{ key: 1, number: 1, answered: true, flagged: true, label: "Question 1" }, { key: 2, number: 2, answered: false, label: "Question 2" }]} />);
  expect(screen.getByTestId("grid-1-flag")).toBeTruthy();
  expect(screen.queryByTestId("grid-2-flag")).toBeNull();
});

test("plain words keep the container's padding (an event's description)", async () => {
  await render(<MathText text="A bright day at the field." containerStyle={{ paddingHorizontal: 16 }} testID="desc" />);
  expect(screen.getByTestId("desc")).toHaveStyle({ paddingHorizontal: 16 });
});
