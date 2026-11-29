// Copied from web/src/complabs/inside/assembly.ts; keep the two in step.
// Inside the computer, apart from React: the parts of a system unit and
// what each does, where each is fitted and what must be in before it, what
// happens when the power button is pressed on a half-built computer, the
// ports on the back and which device goes in which, and the questions.

import { shuffled } from '../random';

// The parts the learner fits, in an order that works.
export type PartId = 'motherboard' | 'cpu' | 'cooler' | 'ram' | 'psu' | 'hdd' | 'power-cable' | 'sata-cable';
// Where a part can be offered: the places in the case and on the board.
export type SlotId = 'board-tray' | 'cpu-socket' | 'ram-slot' | 'expansion-slot' | 'psu-bay' | 'drive-bay' | 'power-connector' | 'sata-port';

export interface Part {
  id: PartId;
  name: string;
  // What it does, at the depth the examination asks.
  does: string;
  slot: SlotId;
  // The parts that must be fitted before it, each with why.
  needs: readonly { part: PartId; why: string }[];
  // Why it goes nowhere else, said when it is offered to the wrong place.
  fits: string;
}

export const parts: readonly Part[] = [
  {
    id: 'motherboard', name: 'Motherboard', slot: 'board-tray', needs: [],
    does: 'The main circuit board. Every other part plugs into it or is cabled to it, and its buses carry data, addresses and control signals between them.',
    fits: 'The motherboard is screwed to the large flat side of the case, with its ports showing through the back.',
  },
  {
    id: 'cpu', name: 'Processor (CPU)', slot: 'cpu-socket',
    needs: [{ part: 'motherboard', why: 'The processor sits in a socket on the motherboard, so the motherboard goes in first.' }],
    does: 'The central processing unit: it fetches, decodes and executes the instructions of every program. Inside it are the control unit (CU), the arithmetic and logic unit (ALU) and registers.',
    fits: 'The processor only fits the CPU socket: its pins or pads match that socket and nothing else.',
  },
  {
    id: 'cooler', name: 'Heat sink and fan', slot: 'cpu-socket',
    needs: [
      { part: 'motherboard', why: 'The heat sink is fixed to the motherboard over the processor, so the motherboard goes in first.' },
      { part: 'cpu', why: 'The heat sink sits on top of the processor, so the processor goes into its socket first.' },
    ],
    does: 'Carries heat away from the processor. Without it the processor overheats within seconds and the computer shuts itself down.',
    fits: 'The heat sink and fan sit directly on top of the processor, over the CPU socket.',
  },
  {
    id: 'ram', name: 'RAM module', slot: 'ram-slot',
    needs: [{ part: 'motherboard', why: 'RAM plugs into a memory slot on the motherboard, so the motherboard goes in first.' }],
    does: 'Random access memory: the main (primary) memory. It holds the programs and data in use right now, so the processor can reach them quickly. It is volatile: everything in it is lost when the power goes off.',
    fits: 'A RAM module only fits a memory slot: the notch in its edge lines up with a key in that slot and nowhere else.',
  },
  {
    id: 'psu', name: 'Power supply unit (PSU)', slot: 'psu-bay', needs: [],
    does: 'Changes the alternating current (a.c.) from the mains, about 230 V in Nigeria, into the low direct-current (d.c.) voltages the parts use: 12 V, 5 V and 3.3 V.',
    fits: 'The power supply is a metal box with its own bay at the back of the case, where its mains socket and fan face outwards.',
  },
  {
    id: 'hdd', name: 'Hard disk drive', slot: 'drive-bay', needs: [],
    does: 'Secondary (backing) storage. It keeps the operating system, the programs and your files permanently: it is non-volatile, so nothing is lost when the power goes off.',
    fits: 'A drive slides into a drive bay at the front of the case, where it is held by screws or clips.',
  },
  {
    id: 'power-cable', name: 'Motherboard power cable', slot: 'power-connector',
    needs: [
      { part: 'psu', why: 'This cable comes from the power supply, so the power supply goes in first.' },
      { part: 'motherboard', why: 'This cable plugs into the motherboard, so the motherboard goes in first.' },
    ],
    does: 'Carries d.c. power from the power supply to the motherboard, which shares it out to the processor, the memory and the cards.',
    fits: 'The wide power plug only fits the motherboard\'s power connector, and only one way round.',
  },
  {
    id: 'sata-cable', name: 'Drive data cable (SATA)', slot: 'sata-port',
    needs: [
      { part: 'hdd', why: 'This cable joins the drive to the motherboard, so the drive goes into its bay first.' },
      { part: 'motherboard', why: 'This cable plugs into the motherboard, so the motherboard goes in first.' },
    ],
    does: 'Carries data between the drive and the motherboard. Without it the computer cannot read the drive, so it cannot load the operating system.',
    fits: 'The small flat data plug only fits a drive (SATA) port on the motherboard.',
  },
];

export const slotName: Record<SlotId, string> = {
  'board-tray': 'Side of the case', 'cpu-socket': 'CPU socket', 'ram-slot': 'Memory slot', 'expansion-slot': 'Expansion slot',
  'psu-bay': 'Power supply bay', 'drive-bay': 'Drive bay', 'power-connector': 'Motherboard power connector', 'sata-port': 'Drive (SATA) port',
};

// The slots that are on the motherboard: they are not there to be chosen
// until the motherboard is.
export const onBoard: readonly SlotId[] = ['cpu-socket', 'ram-slot', 'expansion-slot', 'power-connector', 'sata-port'];

export const partOf = (id: PartId): Part => parts.find((p) => p.id === id) as Part;

export type Fitted = ReadonlySet<PartId>;

export type Fit = { ok: true; fitted: Fitted } | { ok: false; why: string };

// Offer a part to a place. It goes in only if that is its place and what
// it depends on is already fitted; otherwise the reason is given.
export function fit(fitted: Fitted, id: PartId, slot: SlotId): Fit {
  const part = partOf(id);
  if (fitted.has(id)) return { ok: false, why: `${part.name} is already fitted.` };
  if (part.slot !== slot) return { ok: false, why: part.fits };
  const missing = part.needs.find((n) => !fitted.has(n.part));
  if (missing) return { ok: false, why: missing.why };
  return { ok: true, fitted: new Set([...fitted, id]) };
}

export const complete = (fitted: Fitted): boolean => parts.every((p) => fitted.has(p.id));

// Pressing the power button. A computer that is not complete fails in the
// way a real one does, which is how a fault is found.
export interface PowerOn { works: boolean; title: string; says: string }

export function powerOn(fitted: Fitted): PowerOn {
  const has = (id: PartId) => fitted.has(id);
  if (!has('psu')) return { works: false, title: 'Nothing happens', says: 'There is no power supply, so no power reaches anything.' };
  if (!has('motherboard')) return { works: false, title: 'Nothing happens', says: 'The power supply has nothing to power: there is no motherboard.' };
  if (!has('power-cable')) return { works: false, title: 'Nothing happens', says: 'The power supply is not connected to the motherboard, so the power button does nothing.' };
  if (!has('cpu')) return { works: false, title: 'Fans spin, nothing else', says: 'Power reaches the board, but with no processor there is nothing to run the BIOS, so the power-on self-test (POST) never starts.' };
  if (!has('cooler')) return { works: false, title: 'It starts, then switches itself off', says: 'With no heat sink and fan the processor overheats within seconds, and the computer shuts down to protect it.' };
  if (!has('ram')) return { works: false, title: 'Beeps and a blank screen', says: 'The POST fails: the BIOS finds no memory. Most computers report this with a pattern of beeps and show nothing on the screen.' };
  if (!has('hdd') || !has('sata-cable')) {
    return { works: false, title: 'POST passes, then "No boot device found"', says: has('hdd')
      ? 'The drive is in its bay but its data cable is not connected, so the BIOS cannot find a drive holding an operating system.'
      : 'There is no drive, so the BIOS cannot find an operating system to load.' };
  }
  return { works: true, title: 'It boots', says: 'The BIOS runs the power-on self-test (POST) and finds the processor, memory and drive. It then loads the operating system from the hard disk into RAM, and the desktop appears. This is booting.' };
}

// The other things on the drawing that are named but not fitted.
export interface Spot { id: string; name: string; does: string }

export const boardSpots: readonly Spot[] = [
  { id: 'rom', name: 'ROM chip (BIOS)', does: 'Read-only memory holding the BIOS, the first program to run when the computer is switched on: it tests the hardware (POST) and starts loading the operating system. It is non-volatile.' },
  { id: 'cmos', name: 'CMOS battery', does: 'A coin cell that keeps the clock running and the BIOS settings saved while the computer is off.' },
  { id: 'expansion', name: 'Expansion slot', does: 'Takes an expansion card that adds a function to the computer: a graphics card, a sound card or a network card.' },
  { id: 'io', name: 'Back-panel ports', does: 'The sockets at the back where devices outside the case are plugged in: keyboard, mouse, monitor, network and sound.' },
];

// Everything that can be pointed at inside the case, for Explore and the questions.
export type InsideId = PartId | 'rom' | 'cmos' | 'expansion' | 'io';

export const insideNames: readonly { id: InsideId; name: string; does: string }[] = [
  ...parts.map((p) => ({ id: p.id, name: p.name, does: p.does })),
  ...boardSpots.map((s) => ({ id: s.id as InsideId, name: s.name, does: s.does })),
];

// The ports on the back, and the devices to be plugged in.
export type PortId = 'power' | 'ps2-keyboard' | 'ps2-mouse' | 'vga' | 'hdmi' | 'usb' | 'ethernet' | 'audio-out' | 'mic' | 'line-in';

export interface Port { id: PortId; name: string; looks: string; does: string }

export const ports: readonly Port[] = [
  { id: 'power', name: 'Power inlet', looks: 'three flat pins in a block, on the power supply', does: 'Takes the mains power cord from the wall socket (through a UPS or stabiliser where there is one).' },
  { id: 'ps2-keyboard', name: 'PS/2 port (keyboard)', looks: 'small, round, purple', does: 'An older round port for a keyboard. New keyboards use USB.' },
  { id: 'ps2-mouse', name: 'PS/2 port (mouse)', looks: 'small, round, green', does: 'An older round port for a mouse. New mice use USB.' },
  { id: 'vga', name: 'VGA port', looks: 'blue, 15 holes in three rows', does: 'Sends the picture to a monitor or projector as an analogue signal.' },
  { id: 'hdmi', name: 'HDMI port', looks: 'flat and wide with two cut corners', does: 'Sends digital picture and sound together to a monitor, television or projector.' },
  { id: 'usb', name: 'USB port', looks: 'a flat rectangle', does: 'Universal serial bus: takes most devices, among them a keyboard, mouse, printer, flash drive, scanner and phone.' },
  { id: 'ethernet', name: 'Ethernet (network) port', looks: 'like a wide telephone socket (RJ-45)', does: 'Takes the network cable that joins the computer to a local area network or a router.' },
  { id: 'audio-out', name: 'Audio out (line out)', looks: 'a small round green socket', does: 'Takes the plug of speakers or headphones.' },
  { id: 'mic', name: 'Microphone in', looks: 'a small round pink socket', does: 'Takes the plug of a microphone.' },
  { id: 'line-in', name: 'Audio in (line in)', looks: 'a small round blue socket', does: 'Brings sound into the computer from another device, such as a radio or a music player, to be recorded.' },
];

export const portOf = (id: PortId): Port => ports.find((p) => p.id === id) as Port;

export interface Device { id: string; name: string; plug: string; ports: readonly PortId[] }

export const devices: readonly Device[] = [
  { id: 'monitor', name: 'Monitor', plug: 'A monitor\'s cable ends in a VGA or an HDMI plug', ports: ['vga', 'hdmi'] },
  { id: 'keyboard', name: 'USB keyboard', plug: 'This keyboard has a flat USB plug', ports: ['usb'] },
  { id: 'mouse', name: 'USB mouse', plug: 'This mouse has a flat USB plug', ports: ['usb'] },
  { id: 'printer', name: 'Printer', plug: 'A printer\'s cable has a flat USB plug at the computer\'s end', ports: ['usb'] },
  { id: 'speakers', name: 'Speakers', plug: 'Speakers have a small round plug, colour-coded green', ports: ['audio-out'] },
  { id: 'network', name: 'Network cable', plug: 'A network cable has a clear RJ-45 plug with a clip', ports: ['ethernet'] },
  { id: 'power-cord', name: 'Power cord', plug: 'The power cord has a three-hole plug', ports: ['power'] },
];

export type Plugged = Readonly<Record<string, PortId>>;

export type Plug = { ok: true; plugged: Plugged } | { ok: false; why: string };

// Several devices can share the USB ports (there are four); every other
// port takes one plug.
export const USB_PORTS = 4;

export function plug(plugged: Plugged, deviceId: string, port: PortId): Plug {
  const device = devices.find((d) => d.id === deviceId);
  if (!device) return { ok: false, why: 'There is no such device.' };
  if (!device.ports.includes(port)) {
    const where = device.ports.map((p) => portOf(p).name).join(' or the ');
    return { ok: false, why: `${device.plug}: it goes in the ${where}, not the ${portOf(port).name}.` };
  }
  const there = Object.entries(plugged).filter(([d, p]) => p === port && d !== deviceId).length;
  if (there >= (port === 'usb' ? USB_PORTS : 1)) return { ok: false, why: `The ${portOf(port).name} is already in use.` };
  return { ok: true, plugged: { ...plugged, [deviceId]: port } };
}

export const allPlugged = (plugged: Plugged): boolean => devices.every((d) => plugged[d.id] !== undefined);

// A question: find on the unlabelled drawing the part or the port that is described.
export interface Question { on: 'inside' | 'ports'; id: string; ask: string; name: string; note: string }

const asks: Record<string, string> = {
  motherboard: 'the main circuit board that every other part connects to',
  cpu: 'the part that fetches, decodes and executes instructions',
  cooler: 'the part that stops the processor overheating',
  ram: 'the volatile memory that holds the programs and data in use',
  psu: 'the part that changes mains a.c. into low-voltage d.c.',
  hdd: 'the non-volatile storage that keeps the operating system and your files',
  'power-cable': 'the cable that brings power to the motherboard',
  'sata-cable': 'the cable that carries data between the drive and the motherboard',
  rom: 'the chip that holds the BIOS',
  cmos: 'the part that keeps the clock and the BIOS settings while the computer is off',
  expansion: 'where a graphics, sound or network card is added',
  io: 'where devices outside the case are plugged in',
  power: 'the port for the mains power cord',
  vga: 'the VGA port, for a monitor or projector',
  hdmi: 'the HDMI port, for digital picture and sound',
  usb: 'a port a flash drive or a printer goes in',
  ethernet: 'the port for the network cable',
  'audio-out': 'the port for the speakers',
  mic: 'the port for a microphone',
  'ps2-keyboard': 'the round port for an older keyboard',
};

export const questions: readonly Question[] = [
  ...insideNames.map((p): Question => ({ on: 'inside', id: p.id, ask: asks[p.id] as string, name: p.name, note: p.does })),
  ...ports.filter((p) => asks[p.id] !== undefined).map((p): Question => ({ on: 'ports', id: p.id, ask: asks[p.id] as string, name: p.name, note: p.does })),
];

// A round of questions: `count` of them in a shuffled order, or only the
// ones missed last time.
export function quiz(count: number, seed: number, only?: readonly string[]): Question[] {
  const pool = only && only.length > 0 ? questions.filter((q) => only.includes(q.id)) : questions;
  return shuffled(pool, seed).slice(0, count);
}
