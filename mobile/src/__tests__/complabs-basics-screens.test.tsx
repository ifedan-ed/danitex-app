// Computer basics on the phone, worked as a learner would: the desktop by
// the finger's four moves, a line corrected on the drawn keys, a drill
// typed on the phone's keyboard against the clock, and the mastery check
// end to end. The progress store stands in for AsyncStorage and the sign-in.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { useState } from "react";

import { BasicsLab, CHECK, TypingBox } from "@/features/labs/computer/basics/BasicsLab";
import { deskCheck, deskTasks, freshDesk, type Desk } from "@/features/labs/computer/basics/desk";
import { Desktop } from "@/features/labs/computer/basics/Desktop";
import { keyRight, keyRound, keys, lineCheck, type AnyQuestion } from "@/features/labs/computer/basics/keys";
import { drills, passages } from "@/features/labs/computer/basics/typing";
import { labOf } from "@/features/labs/computer/catalogue";
import { checkTask } from "@/features/labs/computer/task";

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
// Who is signed in, as far as the app knows: a test may make it not yet known.
let mockId: number | undefined = 7;
jest.mock("@/features/labs/progress", () => ({ useMyId: () => mockId }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());
afterEach(() => jest.restoreAllMocks());

const lab = labOf("basics")!;
// A touch as the phone reports it: where, and when (each a tenth of a second after the last).
let clock = 0;
const at = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y, timestamp: (clock += 100) } });
const icon = (id: string) => screen.getByTestId(`icon-${id}`);
// One touch of an icon: down and up in the same place.
async function touch(id: string) {
  await fireEvent(icon(id), "responderGrant", at(10, 10));
  await fireEvent(icon(id), "responderRelease", at(10, 10));
}
// Where the icons lie, as the phone would report after laying them out: four to a row.
async function layOut() {
  for (const [i, id] of ["notes", "calculator", "paint", "pictures", "photo", "old", "bin"].entries()) {
    await fireEvent(icon(id), "layout", { nativeEvent: { layout: { x: (i % 4) * 78, y: Math.floor(i / 4) * 86, width: 76, height: 84 } } });
  }
}
async function drag(id: string, dx: number, dy: number) {
  await fireEvent(icon(id), "responderGrant", at(0, 0));
  await fireEvent(icon(id), "responderMove", at(dx, dy));
  await fireEvent(icon(id), "responderRelease", at(dx, dy));
}
// The desktop with its state kept, as a task keeps it.
function Held({ start, onDesk }: { start: Desk; onDesk: (d: Desk) => void }) {
  const [desk, setDesk] = useState(start);
  return <Desktop desk={desk} onChange={(d) => { setDesk(d); onDesk(d); }} />;
}

describe("the desktop under a finger", () => {
  it("one tap selects, two quick taps open, and each is named as the mouse's move", async () => {
    let desk = freshDesk();
    await render(<Held start={desk} onDesk={(d) => { desk = d; }} />);
    await touch("paint");
    expect(desk.selected).toBe("paint");
    expect(desk.windows).toHaveLength(0);
    expect(screen.getByTestId("desk-said").props.children).toBe("That was one tap, a click: Paint is selected, not opened.");
    await touch("calculator");
    await touch("calculator");
    expect(desk.windows.map((w) => w.app)).toEqual(["calculator"]);
    expect(screen.getByTestId("desk-said").props.children).toMatch(/^That was two quick taps, a double-click: Calculator opens\.$/);
  });

  it("press and hold opens the right button's menu, and Delete sends the file to the Recycle Bin", async () => {
    let desk = freshDesk();
    await render(<Held start={desk} onDesk={(d) => { desk = d; }} />);
    await fireEvent(icon("old"), "responderGrant", at(10, 10));
    await waitFor(() => expect(desk.menu).toBe("old"), { timeout: 2000 });
    await fireEvent(icon("old"), "responderRelease", at(10, 10));
    // Letting go after the hold is not a click as well: the menu stays.
    expect(desk.menu).toBe("old");
    await fireEvent.press(screen.getByTestId("menu-delete"));
    expect(checkTask(deskTasks.find((x) => x.id === "right")!, desk).done).toBe(true);
  });

  it("a press that moves is a drag: let go over a folder puts the file in it, over nothing leaves it", async () => {
    let desk = freshDesk();
    await render(<Held start={desk} onDesk={(d) => { desk = d; }} />);
    await layOut();
    // The photograph is first in the second row; Pictures is last in the first.
    await drag("photo", 20, 150);
    expect(desk.items.find((i) => i.id === "photo")!.at).toBe("desktop");
    expect(screen.getByTestId("desk-said").props.children).toMatch(/^That was a drag\. Let go over a folder/);
    await drag("photo", 3 * 78, -86);
    expect(desk.items.find((i) => i.id === "photo")!.at).toBe("pictures");
    expect(screen.getByTestId("desk-said").props.children).toBe("That was a drag: Class photo.jpg was dropped on Pictures.");
  });
});

// The keys of a combination ("Ctrl+Shift+Esc") as ids on the drawn board.
const modKey: Record<string, string> = { Ctrl: "CtrlLeft", Alt: "AltLeft", Shift: "ShiftLeft" };
async function answer(q: AnyQuestion) {
  if (q.kind === "key") {
    await fireEvent.press(screen.getByTestId(`key-${keys.find((k) => keyRight(q.q, k.id))!.id}`));
    return;
  }
  const parts = q.q.combo.split("+");
  const last = parts.pop()!;
  for (const m of parts) await fireEvent.press(screen.getByTestId(`key-${modKey[m]}`));
  await fireEvent.press(screen.getByTestId(`key-${keys.find((k) => (k.name.length === 1 ? k.name.toUpperCase() : k.name) === last)!.id}`));
}
// A passage typed in `seconds`: the first key starts the clock, the rest arrive at the end.
async function type(text: string, seconds: number) {
  const clock = jest.spyOn(Date, "now");
  clock.mockReturnValue(1_000_000);
  await fireEvent.changeText(screen.getByTestId("typing-input"), text.slice(0, 1));
  clock.mockReturnValue(1_000_000 + seconds * 1000);
  await fireEvent.changeText(screen.getByTestId("typing-input"), text);
  clock.mockRestore();
}

describe("typing on the phone's keyboard", () => {
  it("marks each character on the passage as it is typed, and a wrong key stays counted when corrected", async () => {
    const onDone = jest.fn();
    await render(<TypingBox text="a sad lad" hints onDone={onDone} />);
    expect(screen.getByTestId("typing-says").props.children.join("")).toMatch(/Tap the passage and start typing.*Next: a\. At a real keyboard, with the left little finger\./);
    const clock = jest.spyOn(Date, "now");
    clock.mockReturnValue(5_000);
    await fireEvent.changeText(screen.getByTestId("typing-input"), "a x");
    await fireEvent.changeText(screen.getByTestId("typing-input"), "a ");
    clock.mockReturnValue(11_000);
    await fireEvent.changeText(screen.getByTestId("typing-input"), "a sad lad");
    // Ten strokes, one wrong: 90%. Nine right characters in six seconds: 18 words a minute.
    expect(onDone).toHaveBeenCalledWith({ wpm: 18, accuracy: 90, seconds: 6, wrong: 0 });
    expect(screen.getByTestId("typing-input").props.editable).toBe(false);
  });

  it("a drill typed to the end gives the speed and accuracy and counts as practice", async () => {
    await render(<BasicsLab lab={lab} seed={1} />);
    await fireEvent.press(screen.getByTestId("tab-typing"));
    // The finger guide the first time, which says honestly what a phone changes.
    await waitFor(() => expect(screen.getByText("This is for a real keyboard")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("guide-start"));
    expect(screen.getByText("Touch typing: home row")).toBeTruthy();
    await type(drills[0]!.text, 30);
    expect(mockRecord).toHaveBeenCalledWith("basics", { kind: "practice" });
    expect(screen.getByText(/^\d+ words a minute at 100% accuracy\.$/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("drill-next"));
    expect(screen.getByText("Touch typing: top row")).toBeTruthy();
  });
});

it("shows the finger guide, not an empty screen, while it is not yet known who is signed in", async () => {
  mockId = undefined;
  try {
    await render(<BasicsLab lab={lab} seed={1} />);
    await fireEvent.press(screen.getByTestId("tab-typing"));
    expect(screen.getByText("How to place your fingers")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("guide-skip"));
    expect(screen.getByText("Touch typing: home row")).toBeTruthy();
  } finally { mockId = 7; }
});

describe("the keyboard", () => {
  it("Backspace on the drawn keys takes the character before the cursor, and the task is done", async () => {
    await render(<BasicsLab lab={lab} seed={1} />);
    await fireEvent.press(screen.getByTestId("tab-keyboard"));
    await fireEvent.press(screen.getAllByTestId("key-F5")[0]!);
    expect(screen.getByTestId("key-says").props.children).toMatch(/^F5 \(function keys\)\./);
    expect(screen.getByLabelText("The line: compputer")).toBeTruthy();
    // The board is drawn twice here (the parts, then the line's): the second is the line's.
    await fireEvent.press(screen.getAllByTestId("key-Backspace")[1]!);
    expect(screen.getByLabelText("The line: computer")).toBeTruthy();
    expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
  });
});

it("the mastery check: the desktop job, the line, eight keys and shortcuts and the passage, all right, is mastery", async () => {
  await render(<BasicsLab lab={lab} seed={3} />);
  await fireEvent.press(screen.getByTestId("tab-check"));
  expect(screen.getByText(/not lowered for a phone/)).toBeTruthy();
  await fireEvent.press(screen.getByTestId("check-start"));

  // Part 1: the photograph into Pictures, the timetable deleted, Notes saved, then shut down from Start.
  expect(screen.getByText(deskCheck[0]!.ask)).toBeTruthy();
  await layOut();
  await drag("photo", 3 * 78, -86);
  await drag("old", 78, 0);
  await fireEvent.press(screen.getByTestId("task-notes"));
  await fireEvent.press(screen.getByTestId("notes-save"));
  await fireEvent.press(screen.getByTestId("desk-start"));
  await fireEvent.press(screen.getByTestId("start-shutdown"));
  expect(screen.getByTestId("desk-off")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("task-finished"));
  await fireEvent.press(screen.getByTestId("check-next"));

  // Part 2: "dear  Sirr" made "Dear Sir," on the drawn keys.
  expect(screen.getByText(lineCheck.ask)).toBeTruthy();
  for (const id of ["Backspace", ",", "Home", "Delete", "ShiftLeft", "D", "Right arrow", "Right arrow", "Right arrow", "Delete"]) await fireEvent.press(screen.getByTestId(`key-${id}`));
  expect(screen.getByLabelText("The line: Dear Sir,")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("task-finished"));
  await fireEvent.press(screen.getByTestId("check-next"));

  // Part 3: the round this seed asks.
  const qs = keyRound(3 + 700, CHECK.keys, CHECK.shortcuts);
  for (const [i, q] of qs.entries()) {
    expect(screen.getByText(`Part 3 of 4: question ${i + 1} of ${qs.length}`)).toBeTruthy();
    await answer(q);
  }

  // Part 4: the passage in 40 seconds, without a slip (both keys arriving before the screen is drawn again).
  await act(async () => { await type(passages[3 % passages.length]!, 40); });
  expect(mockRecord).toHaveBeenCalledWith("basics", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Computer basics")).toBeTruthy();
});
