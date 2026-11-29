// The computer labs' screens on the phone, worked by touch as a learner
// would: a gate's lamp, a truth table, a number-bases round and the mastery
// check, the BIOS boot order, the computer built part by part, the file
// manager's cut and paste, and every lab opening in the app (none sends
// the learner to the website). The progress store stands in for AsyncStorage and the sign-in.
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as WebBrowser from "expo-web-browser";

import ComputerLab from "@/app/(app)/learn/labs/computer/[lab]";
import ComputerLabs from "@/app/(app)/learn/labs/computer";
import { round as basesRound } from "@/features/labs/computer/bases/bases";
import { BasesLab, CHECK } from "@/features/labs/computer/bases/BasesLab";
import { BootLab } from "@/features/labs/computer/boot/BootLab";
import { labOf, labs as allLabs } from "@/features/labs/computer/catalogue";
import { FileManager } from "@/features/labs/computer/files/FileManager";
import { missedOfTask } from "@/features/labs/computer/files/FilesLab";
import { at, HOME } from "@/features/labs/computer/files/fs";
import { pasteAll, removeAll, restoreAll, what } from "@/features/labs/computer/files/manager";
import { freshStart, mastery, practice, type World } from "@/features/labs/computer/files/tasks";
import { place, fromCircuit } from "@/features/labs/computer/gates/GateArt";
import { GatesLab, TableQuiz } from "@/features/labs/computer/gates/GatesLab";
import { gate, truthTable } from "@/features/labs/computer/gates/logic";
import { BuildBench } from "@/features/labs/computer/inside/InsideLab";
import { parts } from "@/features/labs/computer/inside/assembly";

const mockRecord = jest.fn();
let mockLab = "gates";
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({ lab: mockLab }) }));
jest.mock("expo-web-browser", () => ({ openBrowserAsync: jest.fn(async () => ({})) }));

beforeEach(() => mockRecord.mockClear());
const lab = (id: string) => labOf(id)!;

test("a gate's lamp lights when its inputs make a 1", async () => {
  await render(<GatesLab lab={lab("gates")} seed={1} />);
  expect(screen.getByText("The lamp is off: X = 0.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("switch-A"));
  await fireEvent.press(screen.getByTestId("switch-B"));
  expect(screen.getByText("The lamp is on: X = 1.")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("gate-XOR"));
  expect(screen.getByText("The lamp is off: X = 0.")).toBeTruthy();
});

test("a truth table is checked only when every row has an answer, and marked", async () => {
  const c = gate("OR", gate("AND", "A", "B"), "C");
  const onChecked = jest.fn();
  await render(<TableQuiz circuit={c} title="Complete it." onChecked={onChecked} />);
  const rows = truthTable(c);
  expect(screen.getByTestId("table-check").props.accessibilityState.disabled).toBe(true);
  for (const [i, r] of rows.entries()) await fireEvent.press(screen.getByTestId(`row-${i}-${i === 0 ? 1 - r.out : r.out}`));
  await fireEvent.press(screen.getByTestId("table-check"));
  expect(onChecked).toHaveBeenCalledWith(false);
  expect(screen.getByText("1 row is wrong.")).toBeTruthy();
});

test("the circuit drawing places a gate level with what feeds it", () => {
  const { placed, width, height } = place(fromCircuit(gate("AND", "A", "B")), { A: 1, B: 1 });
  expect(placed.inputs.map((p) => p.y)).toEqual([28, 74]);
  expect(placed.gates[0]).toMatchObject({ kind: "AND", y: 51, value: 1 });
  expect([width, height]).toEqual([188, 102]);
});

test("number bases: a practice answer is marked at once, and ten right in the check is mastery", async () => {
  await render(<BasesLab lab={lab("bases")} seed={5} />);
  await fireEvent.press(screen.getByTestId("tab-check"));
  await fireEvent.press(screen.getByTestId("check-start"));
  const qs = basesRound(CHECK, 5 + 500);
  for (const q of qs) {
    await fireEvent.changeText(screen.getByLabelText(/^Your answer in/), q.answer.toLowerCase());
    await fireEvent.press(screen.getByTestId("answer-check"));
  }
  expect(mockRecord).toHaveBeenCalledWith("bases", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Number bases")).toBeTruthy();
});

test("the BIOS boot order: the USB drive moved first and saved starts the installer", async () => {
  await render(<BootLab lab={lab("boot")} seed={2} />);
  await fireEvent.press(screen.getByTestId("tab-bios"));
  // Factory order: hard disk, DVD, USB, network. Down twice to the USB drive, up the order twice, F10.
  await fireEvent.press(screen.getByLabelText("Down arrow: highlight the device below"));
  await fireEvent.press(screen.getByLabelText("Down arrow: highlight the device below"));
  await fireEvent.press(screen.getByLabelText("Plus: move the device up the order"));
  await fireEvent.press(screen.getByLabelText("Plus: move the device up the order"));
  await fireEvent.press(screen.getByTestId("bios-save"));
  expect(screen.getByText("The installer on the USB drive starts.")).toBeTruthy();
  expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
});

test("inside the computer: every part tapped into its place boots, with no slips", async () => {
  const booted = jest.fn();
  await render(<BuildBench aided={false} onBooted={booted} />);
  for (const p of parts) {
    await fireEvent.press(screen.getByTestId(`part-${p.id}`));
    await fireEvent.press(screen.getByTestId(`hot-${p.slot}`));
  }
  await fireEvent.press(screen.getByTestId("power"));
  expect(screen.getByText("It boots")).toBeTruthy();
  expect(booted).toHaveBeenCalledWith(0);
});

test("inside the computer: a part offered to the wrong place is refused and said why", async () => {
  await render(<BuildBench aided />);
  await fireEvent.press(screen.getByTestId("part-cpu"));
  await fireEvent.press(screen.getByTestId("hot-psu-bay"));
  expect(screen.getByText(parts.find((p) => p.id === "cpu")!.fits)).toBeTruthy();
});

test("the file manager: select, cut, open a folder by tapping it twice, paste", async () => {
  let world: World = { fs: freshStart(), cwd: HOME };
  const onChange = (w: World) => { world = w; view.rerender(<FileManager world={world} onChange={onChange} />); };
  const view = await render(<FileManager world={world} onChange={onChange} />);
  await fireEvent.press(screen.getByTestId("place-Downloads"));
  await fireEvent.press(screen.getByTestId("item-song.mp3"));
  await fireEvent.press(screen.getByTestId("tool-Cut"));
  await fireEvent.press(screen.getByTestId("place-Music"));
  await fireEvent.press(screen.getByTestId("tool-Paste"));
  expect(at(world.fs, "Music/song.mp3")?.doc).toBe("song");
  expect(at(world.fs, "Downloads/song.mp3")).toBeUndefined();
  await fireEvent.press(screen.getByTestId("place-Documents"));
  await fireEvent.press(screen.getByTestId("item-Old homework"));
  await fireEvent.press(screen.getByTestId("item-Old homework"));
  expect(world.cwd).toBe(at(world.fs, "Documents/Old homework")?.id);
});

test("the file manager asks before deleting from the USB drive, which has no Recycle Bin", async () => {
  let world: World = { fs: freshStart(), cwd: HOME };
  const onChange = (w: World) => { world = w; view.rerender(<FileManager world={world} onChange={onChange} />); };
  const view = await render(<FileManager world={world} onChange={onChange} />);
  await fireEvent.press(screen.getByTestId("place-USB Drive (E:)"));
  await fireEvent.press(screen.getByTestId("item-Project.pptx"));
  await fireEvent.press(screen.getByTestId("tool-Delete"));
  expect(screen.getByText("Delete permanently?")).toBeTruthy();
  await fireEvent.press(screen.getByTestId("confirm-yes"));
  expect(at(world.fs, "E:/Project.pptx")).toBeUndefined();
  expect(world.fs.bin).toEqual([]);
});

test("moves over several items keep what went through before one is refused", () => {
  const fs = freshStart();
  const bio = at(fs, "Documents/Biology.docx")!.id;
  const docs = at(fs, "Documents")!.id;
  const music = at(fs, "Music")!.id;
  // Biology moves to Music; Documents itself is one of the computer's own folders and is refused.
  const r = pasteAll(fs, { ids: [bio, docs], mode: "cut" }, music);
  expect(r.count).toBe(1);
  expect(r.why).toMatch(/computer's own folders/);
  expect(at(r.fs, "Music/Biology.docx")).toBeTruthy();
  const gone = removeAll(r.fs, [at(r.fs, "Music/Biology.docx")!.id]);
  expect(gone.fs.bin.map((b) => b.item.name)).toEqual(["Biology.docx"]);
  const back = restoreAll(gone.fs, [bio]);
  expect(at(back.fs, "Music/Biology.docx")).toBeTruthy();
  expect(what(["a"])).toBe("a");
  expect(what(["a", "b"])).toBe("2 items");
});

test("a task that asks for a path misses it until it is typed exactly", () => {
  const task = practice.find((t) => t.id === "p-rename")!;
  const fs0 = freshStart();
  expect(missedOfTask(task, { fs: fs0, cwd: HOME }, "")).toContain("The full path of Science Fair.jpg");
  const m = mastery[0]!;
  expect(missedOfTask(m, { fs: fs0, cwd: HOME }, "")[0]).toMatch(/Term 2/);
});

test("every computer lab is worked in the app: none is a card that opens the website", async () => {
  await render(<ComputerLabs />);
  for (const l of allLabs) expect(screen.getByTestId(`complab-${l.id}`)).toBeTruthy();
  expect(screen.queryByText(/website/i)).toBeNull();
  for (const l of allLabs) {
    mockLab = l.id;
    const view = await render(<ComputerLab />);
    expect(screen.getByTestId(`complab-${l.id}-screen`)).toBeTruthy();
    // A lab made for a keyboard and a mouse says what a phone changes.
    expect(screen.queryByTestId("on-phone") !== null).toBe(["basics", "word", "sheets", "databases", "slides", "graphics", "email", "browser", "networks", "flowcharts", "safety", "python", "go", "linux"].includes(l.id));
    await view.unmount();
  }
  expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
});
