// Computer safety and ethics on the phone, worked as a learner would: the
// first workstation moves by − and + and the footrest chips; the old
// definitions missing the worm and a worm refused Clean; and the mastery
// check passed through the screen (a workstation and a room set, the
// infected computer cleaned in the safe order, a password typed, six
// situations judged), then one handed in untouched, which says what was missed.
import { fireEvent, render, screen, within } from "@testing-library/react-native";

import { labOf } from "@/features/labs/computer/catalogue";
import { checkSet } from "@/features/labs/computer/safety/check";
import type { Station } from "@/features/labs/computer/safety/desk";
import { situations, rightReason } from "@/features/labs/computer/safety/ethics";
import { SafetyLab } from "@/features/labs/computer/safety/SafetyLab";
import { solveStation } from "@/features/labs/computer/safety/solutions";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const SEED = 5;
const press = async (id: string) => { await fireEvent.press(screen.getByTestId(id)); };
const flip = async (id: string, on: boolean) => { await fireEvent(screen.getByTestId(id), "valueChange", on); };
const stepTo = async (id: string, from: number, to: number, step = 1) => {
  for (let v = from; v !== to; v += Math.sign(to - from) * step) await press(`${id}-${to > from ? "more" : "less"}`);
};
const lab = async () => render(<SafetyLab lab={labOf("safety")!} seed={SEED} />);

async function setStation(from: Station, to: Station) {
  const a = from.desk;
  const b = to.desk;
  await stepTo("seat", a.seat, b.seat); await stepTo("back", a.back, b.back, 5); await stepTo("screen-height", a.screenTop, b.screenTop);
  await stepTo("screen-distance", a.distance, b.distance); await stepTo("screen-tilt", a.tilt, b.tilt);
  await flip("lumbar", b.lumbar); await flip("wrist-rest", b.wristRest); await flip("blinds", b.blinds);
  await press(`footrest-${b.footrest}`); await press(`keyboard-${b.keyboard}`); await press(`mouse-${b.mouse}`); await press(`window-${b.window}`); await press(`light-${b.light}`); await press(`breaks-${b.breaks}`);
}

async function cleanComputer() {
  const struck = screen.queryByTestId("ransom") !== null;
  await press("av-update");
  const deal = async () => {
    for (const item of screen.queryAllByTestId(/^threat-/)) {
      const name = item.props.testID.slice("threat-".length);
      const virus = within(item).queryByText(/^Virus:/) !== null;
      await press(`${virus ? "clean" : "delete"}-${name}`);
    }
  };
  await press("av-scan-computer"); await deal();
  if (screen.queryByText("Plug in the flash drive")) await press("flash");
  await press("av-scan-flash"); await deal();
  if (struck) { await press("backup-disk"); await press("restore"); await press("backup-disk"); }
}

async function judgeAll(right: boolean) {
  for (let i = 0; i < 6; i++) {
    const tells = screen.getByTestId("tells").props.children as string;
    const s = situations.find((x) => x.tells === tells)!;
    await press(`verdict-${s.verdict}`);
    await fireEvent.press(screen.getByText(right ? rightReason(s) : s.reasons[1]));
    await press("check-next");
  }
}

it("learn: the seat raised a centimetre at a time puts the elbows right; the faults name the injury", async () => {
  await lab();
  expect(screen.getByTestId("faults")).toBeTruthy();
  expect(screen.getByText("RSI in the wrists and forearms; neck and shoulder pain.")).toBeTruthy();
  await stepTo("seat", 42, 50);
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
  await press("task-next");
  await press("footrest-10");
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
});

it("viruses: the old definitions miss the worm, and a worm cannot be cleaned", async () => {
  await lab();
  await press("part-virus");
  await press("step-2");
  await press("av-scan-computer");
  expect(within(screen.getByTestId("scan-result")).getByText("2 threats found.")).toBeTruthy();
  await press("av-update");
  await press("av-scan-computer");
  expect(within(screen.getByTestId("scan-result")).getByText("3 threats found.")).toBeTruthy();
  await press("clean-usbcopy.exe");
  expect(screen.getByTestId("pc-said").props.children).toMatch(/the whole file is the malware/);
});

it("the mastery check: everything right in one go is mastery", async () => {
  await lab();
  const set = checkSet(SEED, 0);
  await press("tab-check");
  await press("check-start");
  expect(screen.queryByTestId("faults")).toBeNull();
  await setStation(set.station.start(), solveStation(set.station.start()));
  await press("task-finished"); await press("check-next");
  await press("power-stabiliser-ups"); await press("boards-one"); await press("cables-trunking"); await press("cooling-ac");
  await flip("covers", true); await flip("room-blinds", true); await flip("food", false); await press("extinguisher-co2");
  await press("task-finished"); await press("check-next");
  await cleanComputer();
  await press("task-finished"); await press("check-next");
  expect(screen.queryByTestId("pw-judgement")).toBeNull();
  await fireEvent.changeText(screen.getByTestId("pw-input"), "k7#Vq2!mZp9wRt4");
  await press("task-finished"); await press("check-next");
  await judgeAll(true);
  expect(mockRecord).toHaveBeenCalledWith("safety", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Computer safety and ethics")).toBeTruthy();
});

it("a check handed in untouched is not mastery, and says what was missed", async () => {
  await lab();
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 4; i++) { await press("task-finished"); await press("check-next"); }
  await judgeAll(false);
  expect(mockRecord).toHaveBeenCalledWith("safety", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText(/Elbows at about 90°/)).toBeTruthy();
  expect(screen.getByText(/The antivirus definitions are up to date/)).toBeTruthy();
  expect(screen.getByText("The situations: 0 of 6 right, with the right reason.", { exact: false })).toBeTruthy();
});
