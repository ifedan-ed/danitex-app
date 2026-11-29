// Inside Linux on the phone, worked as a learner would: Terminal found from
// the Activities search and pinned by press and hold; a command refused and
// then run with sudo's hidden password; a file renamed and made private in
// Files; VLC installed from Software through the password box, a wrong
// password first; a question marked at once with its reason; the screen
// locked and opened; and a mastery check handed in undone.
import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { LinuxLab } from "@/features/labs/computer/linux/LinuxLab";
import { lookup } from "@/features/labs/computer/linux/fs";
import { machineOf, type Machine } from "@/features/labs/computer/linux/machine";
import { PASSWORD } from "@/features/labs/computer/linux/tasks";
import { Ubuntu } from "@/features/labs/computer/linux/Ubuntu";

// Whole tasks are worked through the screen here: seconds alone, more when
// the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => mockRecord.mockClear());

const press = (id: string) => fireEvent.press(screen.getByTestId(id));
const type = (id: string, text: string) => fireEvent.changeText(screen.getByTestId(id), text);
const done = () => expect(screen.getByText("Done: everything is as it was asked for.")).toBeTruthy();
async function command(line: string) { await type("term-input", line); await fireEvent(screen.getByTestId("term-input"), "submitEditing"); }

// The computer with its state kept, as a task keeps it; `m` is always what it now holds.
let m: Machine;
function Held({ start }: { start: Machine }) {
  const [x, set] = useState(start);
  return <Ubuntu m={x} onChange={(next) => { m = next; set(next); }} locked={false} />;
}
const hold = async (start: Machine) => { m = start; await render(<Held start={start} />); };

it("finds Terminal from the Activities search and pins it by press and hold", async () => {
  await render(<LinuxLab lab={labOf("linux")!} seed={0} />);
  expect(screen.getByText("GNOME")).toBeTruthy();
  await press("activities");
  await type("overview-search", "term");
  await press("grid-terminal");
  done();
  await press("step-3");
  await fireEvent(screen.getByTestId("dock-terminal"), "longPress");
  await press("menu-Pin to Dash");
  done();
});

it("refuses a command, then runs it with sudo; the password box hides and is not echoed", async () => {
  await hold(machineOf({ open: ["terminal"] }));
  await command("mkdir /opt/school");
  expect(screen.getByText("mkdir: cannot create directory ‘/opt/school’: Permission denied")).toBeTruthy();
  await command("sudo mkdir /opt/school");
  expect(screen.getByTestId("term-input").props.secureTextEntry).toBe(true);
  await command(PASSWORD);
  expect(lookup(m.fs, "/opt/school")?.owner).toBe("root");
  expect(screen.queryByText(new RegExp(PASSWORD))).toBeNull();
  await type("term-input", "cd Doc");
  await press("term-key-Tab");
  expect(screen.getByTestId("term-input").props.value).toBe("cd Documents/");
});

it("renames a file in Files and makes another private in its Properties", async () => {
  await hold(machineOf({ open: ["files"], home: { Downloads: { "IMG_2041.jpg": 2150000 }, Documents: { "marks.txt": "Maths 71\n" } } }));
  await press("place-Downloads");
  await press("item-IMG_2041.jpg");
  await press("files-rename");
  await type("files-name", "science-fair.jpg");
  await press("files-name-ok");
  expect(lookup(m.fs, "/home/ada/Downloads/science-fair.jpg")).toBeTruthy();
  await press("place-Documents");
  await press("item-marks.txt");
  await press("files-props");
  await press("props-tab-perm");
  await press("perm-group-none");
  await press("perm-others-none");
  expect(screen.getByTestId("props-ls").props.children).toBe("-rw-------");
});

it("installs VLC from Software after the password box, refusing a wrong password", async () => {
  await hold(machineOf({ open: ["software"] }));
  await type("soft-search", "vlc");
  await press("soft-app-VLC media player");
  await press("soft-install");
  await type("auth-password", "wrong");
  await press("auth-ok");
  expect(screen.getByText("Sorry, that didn’t work. Please try again.")).toBeTruthy();
  await type("auth-password", PASSWORD);
  await press("auth-ok");
  expect(m.pkgs.installed.vlc?.source).toBe("deb");
  expect(screen.getByTestId("soft-open")).toBeTruthy();
});

it("locks from the system menu and opens with the password only", async () => {
  await hold(machineOf({ open: ["files"] }));
  await press("system-menu");
  await press("menu-Lock");
  expect(m.locked).toBe(true);
  await type("lock-password", "nope");
  await press("lock-unlock");
  expect(screen.getByTestId("lock-screen")).toBeTruthy();
  await type("lock-password", PASSWORD);
  await press("lock-unlock");
  expect(screen.queryByTestId("lock-screen")).toBeNull();
});

it("marks a question at once in practice, with the reason", async () => {
  await render(<LinuxLab lab={labOf("linux")!} seed={0} />);
  await press("part-about");
  expect(screen.getByText("Operating systems in the syllabus")).toBeTruthy();
  await fireEvent.press(screen.getByText("a distribution"));
  expect(screen.getByTestId("why-kernel").props.children).toMatch(/^No: a kernel\./);
});

it("a mastery check handed in undone is Not yet, and is recorded as not passed", async () => {
  await render(<LinuxLab lab={labOf("linux")!} seed={0} />);
  await press("tab-check");
  await press("check-start");
  expect(screen.queryByLabelText("What is checked")).toBeNull();
  for (let i = 0; i < 7; i++) { await press("task-finished"); await press("check-next"); }
  expect(mockRecord).toHaveBeenCalledWith("linux", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText("0 of 7")).toBeTruthy();
});
