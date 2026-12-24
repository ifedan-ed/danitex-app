// The networks desk on the phone, worked as a learner would: devices put on
// the desk from the tray, a cable refused and then dragged from a computer
// to the switch, a device dragged across the desk, a packet sent; and the
// mastery check (a ring of five built by taps, the access point switched
// on, five networks named) passed through the screen, and one handed in
// untouched that says what was missed.
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";

import { labOf } from "@/features/labs/computer/catalogue";
import { NetApp } from "@/features/labs/computer/networks/NetApp";
import { NetworksLab } from "@/features/labs/computer/networks/NetworksLab";
import { byName, W, type Net } from "@/features/labs/computer/networks/net";
import { itemOf } from "@/features/labs/computer/networks/scopes";
import { guided, mastery } from "@/features/labs/computer/networks/tasks";

// Whole tasks and checks are worked through the screen here: seconds alone, more
// when the suites run on a busy machine, where jest's 5 s timed them out falsely.
jest.setTimeout(60_000);

const mockRecord = jest.fn();
jest.mock("@/features/labs/stores", () => ({ computerProgress: { use: () => ({ progress: {}, record: mockRecord }) } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
beforeEach(() => {
  mockRecord.mockClear();
  jest.useFakeTimers();
});
afterEach(() => { jest.useRealTimers(); });

// Let each successful packet finish its animated trip before leaving the desk.
const finishTrip = () => act(async () => { jest.advanceTimersByTime(3000); });

// The desk is drawn 340 points wide until it is laid out.
const s = 340 / W;
const press = (id: string) => fireEvent.press(screen.getByTestId(id));
// A finger on the desk at a point of it (desk units), perhaps moved to another, and lifted.
async function touch(x: number, y: number, to?: { x: number; y: number }) {
  const desk = screen.getByTestId("net-desk");
  await fireEvent(desk, "responderGrant", { nativeEvent: { locationX: x * s, locationY: y * s, pageX: x * s, pageY: y * s } });
  const end = to ?? { x, y };
  if (to) await fireEvent(desk, "responderMove", { nativeEvent: { pageX: end.x * s, pageY: end.y * s } });
  await fireEvent(desk, "responderRelease", { nativeEvent: { pageX: end.x * s, pageY: end.y * s } });
}
// A tap on a tray device (a press that does not move).
async function tray(kind: string) {
  const el = screen.getByTestId(`tray-${kind}`);
  await fireEvent(el, "responderGrant", { nativeEvent: { pageX: 5, pageY: 5 } });
  await fireEvent(el, "responderRelease", { nativeEvent: { pageX: 5, pageY: 5 } });
}
const said = () => screen.getByTestId("net-said").props.children as string;

let net: Net;
function Held({ start }: { start: Net }) {
  const [n, set] = useState(start);
  return <NetApp net={n} onChange={(next) => { net = next; set(next); }} />;
}
const at = (name: string) => { const d = byName(net, name)!; return [d.x, d.y] as const; };

it("refuses fibre on a computer, joins by a drag, moves a device, and sends a packet", async () => {
  net = guided[1]!.start().net;
  await render(<Held start={net} />);
  await press("cable-fibre");
  await touch(...at("Computer 1"));
  await touch(...at("Switch"));
  expect(said()).toMatch(/^Computer 1 has no socket for fibre-optic cable/);
  await press("cable-utp");
  const [sx, sy] = at("Switch");
  await touch(...at("Computer 1"), { x: sx, y: sy });
  expect(net.links).toHaveLength(1);
  expect(said()).toBe("Computer 1 and Switch joined by twisted-pair cable (UTP).");
  // With no cable chosen, a drag moves the device.
  await press("cable-utp");
  await touch(...at("Computer 3"), { x: 470, y: 200 });
  expect(at("Computer 3")).toEqual([470, 200]);
  await press("cable-utp");
  await touch(...at("Computer 2"));
  await touch(...at("Switch"));
  await press("from-Computer 1");
  await press("to-Computer 2");
  await press("net-send");
  await finishTrip();
  expect(said()).toBe("Delivered: Computer 1 → Switch → Computer 2. The switch sent it out of one port only, the addressed device's.");
});

it("places from the tray by two taps or a tap on the desk, and fits a terminator only at a bus's end", async () => {
  net = guided[0]!.start().net;
  await render(<Held start={net} />);
  await tray("switch");
  expect(said()).toMatch(/^Tap the desk where the switch goes/);
  await touch(300, 300);
  expect(at("Switch")).toEqual([300, 300]);
  await tray("pc"); await tray("pc");
  await tray("pc"); await tray("pc");
  await tray("pc"); await tray("pc");
  expect(net.devices.map((d) => d.name)).toEqual(["Switch", "Computer 1", "Computer 2", "Computer 3"]);
  await press("cable-coax");
  await touch(...at("Computer 1")); await touch(...at("Computer 2"));
  await touch(...at("Computer 2")); await touch(...at("Computer 3"));
  await press("cable-coax");
  await touch(...at("Computer 2"));
  await press("dev-term");
  expect(said()).toMatch(/Computer 2 is in the middle of the bus/);
});

// A seed whose check is the ring and the access point left off.
const SEED = Array.from({ length: 500 }, (_, i) => i).find((x) => { const [b, f] = mastery(x); return b?.id === "m-ring" && f?.id === "m-fault-wap"; })!;

it("the mastery check: a ring built, the fault found, five networks named, is mastery", async () => {
  await render(<NetworksLab lab={labOf("networks")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 5; i++) { await tray("pc"); await tray("pc"); }
  await press("cable-utp");
  // The tray's free spots: across the top row from (60, 60), 96 apart.
  const spot = (n: number) => [60 + 96 * (n - 1), 60] as const;
  for (const [a, b] of [[1, 2], [2, 3], [3, 4], [4, 5]]) { await touch(...spot(a)); await touch(...spot(b)); }
  // Computer 1 to Computer 5 by the panel: chosen, then Join to.
  await press("cable-utp");
  await touch(...spot(1));
  await press("join-Computer 5");
  expect(screen.queryByTestId("net-shape")).toBeNull();
  await press("task-finished");
  await press("check-next");

  await press("from-Phone");
  await press("to-Printer");
  await press("net-send");
  expect(said()).toBe("Not delivered: the access point is switched off.");
  await touch(420, 200);
  await press("dev-power");
  await press("net-send");
  await finishTrip();
  expect(said()).toMatch(/^Delivered/);
  await press("task-finished");
  await press("check-next");

  for (const id of mastery(SEED)[2]!.start().quiz!.items) await press(`scope-${id}-${itemOf(id).scope}`);
  expect(screen.queryByText(/^Right\./)).toBeNull();
  await press("task-finished");
  await press("check-next");
  expect(mockRecord).toHaveBeenCalledWith("networks", { kind: "check", passed: true });
  expect(screen.getByText("Mastered: Networks")).toBeTruthy();
});

it("a check handed in untouched is not yet, with what was missed", async () => {
  await render(<NetworksLab lab={labOf("networks")!} seed={SEED} />);
  await press("tab-check");
  await press("check-start");
  for (let i = 0; i < 3; i++) { await press("task-finished"); await press("check-next"); }
  expect(mockRecord).toHaveBeenCalledWith("networks", { kind: "check", passed: false });
  expect(screen.getByText("Not yet")).toBeTruthy();
  expect(screen.getByText(/• Every phone can reach the printer/)).toBeTruthy();
});
