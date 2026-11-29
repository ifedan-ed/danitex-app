// The presentation program on the phone, worked as a learner would: the
// mastery check's five-slide deck built from its brief by taps and typing
// (a slide deleted, new slides with their layouts, placeholders typed in,
// pictures, slides moved, a transition applied to all) and shown from the
// first slide to the end; and what the program refuses.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { deckOf, slideOf, type Deck } from "@/features/labs/computer/slides/deck";
import { SlidesApp } from "@/features/labs/computer/slides/SlidesApp";
import { SlidesLab } from "@/features/labs/computer/slides/SlidesLab";

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);

// The program with its state kept, as a task keeps it; `deck` is always what it now holds.
let deck: Deck;
function Held({ start }: { start: Deck }) {
  const [d, set] = useState(start);
  return <SlidesApp deck={d} onChange={(next) => { deck = next; set(next); }} />;
}
const hold = (start: Deck) => { deck = start; return render(<Held start={start} />); };

it("a layout with no place for a picture refuses one and says which layouts take it; the last slide cannot be deleted", async () => {
  await hold(deckOf(slideOf("content", { title: "Rules" })));
  await press("slides-picture");
  expect(screen.getByTestId("slides-said").props.children).toBe("The Title and Content layout has no placeholder for a picture. Choose Two Content or Picture with Caption first.");
  expect(screen.queryByTestId("picture-school")).toBeNull();
  await press("slides-delete");
  expect(screen.getByTestId("slides-said").props.children).toBe("A presentation keeps at least one slide.");
  // With the layout changed the text stays, and the picture goes in.
  await press("slides-layout");
  await press("layout-two");
  await press("slide-picture");
  await press("picture-school");
  expect(deck.slides[0]).toMatchObject({ layout: "two", title: "Rules", picture: "school" });
});

it("the slide sorter shows every slide in order, and Move earlier and Move later put them right", async () => {
  await hold(deckOf(slideOf("title-only", { title: "B" }), slideOf("title-only", { title: "A" }), slideOf("title-only", { title: "C" })));
  await fireEvent.press(screen.getByText("Slide sorter"));
  expect(deck.view).toBe("sorter");
  await press("sorter-2");
  await press("slides-earlier");
  expect(deck.slides.map((s) => s.title)).toEqual(["A", "B", "C"]);
  expect(screen.getByTestId("slides-earlier").props.accessibilityState.disabled).toBe(true);
  expect(screen.getByLabelText("Slide 1: A, Title Only")).toBeTruthy();
});

it("the mastery check: the deck built from the brief and shown to the end is mastery", async () => {
  await render(<SlidesLab lab={labOf("slides")!} />);
  await press("tab-check");
  await press("check-start");
  // The Draft slide goes; Rules gets its other two points.
  await press("strip-2");
  await press("slides-delete");
  await type("slide-points", "No food or drink\nShut down properly\nReport faults");
  // Rules to the front, then the title slide added after it and moved before it.
  await press("slides-earlier");
  await press("slides-new");
  await press("new-title");
  await press("slides-earlier");
  await type("slide-title", "The Computer Room");
  await type("slide-subtitle", "SS2 Data Processing");
  // Power, after Rules: two contents, with the computer's picture.
  await press("strip-2");
  await press("slides-new");
  await press("new-two");
  await type("slide-title", "Power");
  await type("slide-points", "Use a UPS\nDo not overload sockets");
  await press("slides-picture");
  await press("picture-computer");
  // The chart with its caption, after Power.
  await press("slides-new");
  await press("new-picture");
  await type("slide-title", "Faults reported this term");
  await press("slide-picture");
  await press("picture-chart");
  expect(screen.getByTestId("slides-status").props.children).toBe("Slide 4 of 5 · Picture with Caption · Transition: None");
  await press("slides-transition");
  await press("transition-fade");
  await press("slides-apply-all");
  // The show: a tap for each slide, the black screen at the end, and out.
  await press("slides-show");
  for (let i = 1; i <= 5; i++) {
    expect(screen.getByTestId("show-status").props.children).toMatch(new RegExp(`^Slide ${i} of 5, with Fade\\.`));
    await press("show-screen");
  }
  expect(screen.getByText("End of slide show. Tap to exit.")).toBeTruthy();
  await press("show-screen");
  await press("task-finished");
  await press("check-next");
  expect(mockRecord).toHaveBeenCalledWith("slides", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Presentations")).toBeTruthy();
});
