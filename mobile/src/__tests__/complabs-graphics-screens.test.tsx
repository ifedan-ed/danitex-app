// The graphics lab on the phone, worked as a learner would: pixels painted
// by finger strokes and taps, a line made by two taps, the colour picker
// and undo; shapes drawn, moved, set by their numbers and grouped on the
// page; and the mastery check passed (and failed) through the screens.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { blank, paintOf, type Bitmap, type Paint } from "@/features/labs/computer/graphics/bitmap";
import type { Colour } from "@/features/labs/computer/graphics/colours";
import { DrawApp } from "@/features/labs/computer/graphics/DrawApp";
import { checkDrawTask, type DrawState } from "@/features/labs/computer/graphics/drawTasks";
import { GraphicsLab } from "@/features/labs/computer/graphics/GraphicsLab";
import { PaintApp } from "@/features/labs/computer/graphics/PaintApp";
import { checkPaintTask, pictures } from "@/features/labs/computer/graphics/pictures";
import { answerOf, ask, checkRound } from "@/features/labs/computer/graphics/resolution";
import { drawingOf, flat } from "@/features/labs/computer/graphics/vector";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = async (id: string) => { await fireEvent.press(screen.getByTestId(id)); };
// A touch at a place on a view, as the phone reports it: where on the view, and where on the screen.
const at = (x: number, y: number) => ({ nativeEvent: { locationX: x, locationY: y, pageX: x, pageY: y, timestamp: 0 } });
const touchOn = async (id: string, from: [number, number], to?: [number, number]) => {
  await fireEvent(screen.getByTestId(id), "responderGrant", at(...from));
  if (to) await fireEvent(screen.getByTestId(id), "responderMove", at(...to));
  await fireEvent(screen.getByTestId(id), "responderRelease", at(...(to ?? from)));
};
// Until the phone lays it out, the canvas and the page are 300 points wide.
const pixel = (w: number, x: number, y: number): [number, number] => [((x + 0.5) * 300) / w, ((y + 0.5) * 300) / w];
const spot = (x: number, y: number): [number, number] => [x * 0.75, y * 0.75];

async function paintPicture(target: Bitmap) {
  await press("paint-tool-pencil");
  for (const c of new Set(target.px)) {
    if (c === "white") continue;
    await press(`paint-colour-${c}`);
    // One stroke along each run of the colour in a row, as a finger would paint it.
    for (let y = 0; y < target.h; y++) {
      for (let x = 0; x < target.w; x++) {
        if (target.px[y * target.w + x] !== c || (x > 0 && target.px[y * target.w + x - 1] === c)) continue;
        let end = x;
        while (end + 1 < target.w && target.px[y * target.w + end + 1] === c) end++;
        await touchOn("paint-canvas", pixel(target.w, x, y), end > x ? pixel(target.w, end, y) : undefined);
      }
    }
  }
}

let paint: Paint;
function HeldPaint({ start }: { start: Paint }) {
  const [p, set] = useState(start);
  return <PaintApp paint={p} marking onChange={(next) => { paint = next; set(next); }} />;
}
let drawing: DrawState;
function HeldDraw({ start }: { start: DrawState }) {
  const [d, set] = useState(start);
  return <DrawApp drawing={d} target={d.target} onChange={(next) => { drawing = next; set(next); }} />;
}

it("paints a stroke by finger, a line by two taps, takes a colour with the picker, and undoes", async () => {
  paint = paintOf(blank(10, 10));
  await render(<HeldPaint start={paint} />);
  await press("paint-colour-red");
  await touchOn("paint-canvas", pixel(10, 0, 0), pixel(10, 4, 0));
  expect(paint.bmp.px.slice(0, 6)).toEqual(["red", "red", "red", "red", "red", "white"]);
  await press("paint-tool-line");
  await press("paint-colour-blue");
  await touchOn("paint-canvas", pixel(10, 0, 9));
  expect(screen.getByTestId("paint-said").props.children).toMatch(/^First end at column 1, row 10/);
  await touchOn("paint-canvas", pixel(10, 9, 9));
  expect(paint.bmp.px.slice(90).every((c) => c === "blue")).toBe(true);
  await press("paint-tool-picker");
  await touchOn("paint-canvas", pixel(10, 2, 0));
  expect(screen.getByTestId("paint-said").props.children).toBe("Colour taken: red. The pencil now paints with it.");
  await press("paint-undo");
  await press("paint-undo");
  expect(paint.bmp.px.every((c) => c === "white")).toBe(true);
  await press("paint-undo");
  expect(screen.getByTestId("paint-said").props.children).toBe("There is nothing to undo.");
});

it("shows how many pixels differ from the picture to copy", async () => {
  paint = paintOf(blank(8, 8), pictures.letterT);
  await render(<HeldPaint start={paint} />);
  await press("paint-wrong");
  expect(screen.getByTestId("paint-wrong-count").props.children).toBe("16 pixels differ.");
  await paintPicture(pictures.letterT);
  expect(screen.getByTestId("paint-wrong-count").props.children).toBe("Every pixel matches.");
});

it("draws by a drag and by a tap, moves by a drag, takes typed numbers, and groups two chosen together", async () => {
  drawing = { ...drawingOf(), target: null };
  await render(<HeldDraw start={drawing} />);
  await press("draw-tool-rect");
  await touchOn("draw-page", spot(40, 40), spot(160, 120));
  expect(flat(drawing)[0]?.leaf).toMatchObject({ kind: "rect", x: 40, y: 40, w: 120, h: 80 });
  await press("draw-tool-ellipse");
  await touchOn("draw-page", spot(250, 150));
  expect(flat(drawing)[1]?.leaf).toMatchObject({ kind: "ellipse", w: 80, h: 60 });
  await touchOn("draw-page", spot(60, 60), spot(85, 70));
  expect(flat(drawing)[0]?.leaf).toMatchObject({ x: 65, y: 50 });
  await fireEvent.changeText(screen.getByTestId("draw-W"), "150");
  await press("draw-fill-yellow");
  await press("draw-outline-none");
  expect(flat(drawing)[0]?.leaf).toMatchObject({ w: 150, fill: "yellow", stroke: null });
  await press("draw-group");
  expect(screen.getByTestId("draw-said").props.children).toMatch(/Grouping needs two or more objects/);
  await press("draw-adding");
  await press("draw-object-2");
  await press("draw-group");
  expect(drawing.shapes.map((s) => s.kind)).toEqual(["group"]);
  await press("draw-align");
  await press("align-centre");
  expect(screen.getByTestId("draw-said").props.children).toBe("Align centre, with the page.");
});

const SEED = 5;
const fill = (c: Colour | "none") => press(`draw-fill-${c}`);

it("the mastery check: the picture, the drawing to the brief and the questions right is mastery", async () => {
  expect(checkPaintTask(SEED).id).toBe("check-traffic");
  expect(checkDrawTask(SEED).id).toBe("check-merit");
  await render(<GraphicsLab lab={labOf("graphics")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  expect(screen.queryByTestId("paint-wrong")).toBeNull();
  await paintPicture(pictures.traffic);
  await press("task-finished");
  await press("check-next");
  // The merit badge.
  await press("draw-tool-ellipse");
  await touchOn("draw-page", spot(100, 30), spot(300, 230));
  await fill("white");
  await press("draw-outline-black");
  await press("draw-width-6");
  await press("draw-tool-star");
  await touchOn("draw-page", spot(140, 70), spot(260, 190));
  await fill("red");
  await press("draw-all");
  await press("draw-group");
  await press("draw-tool-text");
  await touchOn("draw-page", spot(150, 250));
  await fireEvent.changeText(screen.getByTestId("draw-text"), "MERIT");
  await fill("black");
  await fireEvent.changeText(screen.getByTestId("draw-H"), "30");
  await fireEvent.changeText(screen.getByTestId("draw-X"), "158");
  await press("task-finished");
  await press("check-next");
  for (const q of checkRound(SEED + 900)) {
    expect(screen.getByText(ask(q))).toBeTruthy();
    const a = String(answerOf(q));
    const input = screen.queryByTestId("answer-input");
    if (input) await fireEvent.changeText(input, a);
    else await fireEvent.press(screen.getByText(a));
    await press("answer-check");
  }
  expect(mockRecord).toHaveBeenCalledWith("graphics", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Graphics")).toBeTruthy();
  expect(screen.getByText("6 of 6")).toBeTruthy();
}, 30_000);

it("a check handed in unfinished is Not yet, with the wrong pixels shown; a retake has another picture", async () => {
  await render(<GraphicsLab lab={labOf("graphics")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  const first = checkPaintTask(SEED).ask;
  expect(screen.getByText(first)).toBeTruthy();
  await press("task-finished");
  await press("check-next");
  await press("task-finished");
  await press("check-next");
  for (let i = 0; i < 4; i++) {
    const input = screen.queryByTestId("answer-input");
    if (input) await fireEvent.changeText(input, "1");
    else await fireEvent.press(screen.getAllByRole("radio")[0]!);
    await press("answer-check");
  }
  expect(mockRecord).toHaveBeenCalledWith("graphics", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByLabelText("Your picture, the wrong pixels crossed")).toBeTruthy();
  await fireEvent.press(screen.getByText("Try the check again"));
  expect(screen.queryByText(first)).toBeNull();
}, 30_000);
