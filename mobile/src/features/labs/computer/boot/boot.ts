// Copied from web/src/complabs/boot/boot.ts; keep the two in step.
// Booting: what a computer does between the power button and the desktop.
// The stages, what each checks, how each fails, the boot order kept by the
// BIOS (or UEFI) setup program, and the ways of starting and stopping.
// No React here: these are the rules the screens and the tests share.

import { rng, shuffled } from '../random';
import type { LabTask } from '../task';

export type StageId = 'power' | 'post' | 'firmware' | 'loader' | 'os' | 'login';

export interface Failure {
  // What the person at the computer sees or hears.
  sign: string;
  // Why, and what to look at.
  cause: string;
  // True when the Inside-the-computer lab's power button shows this fault.
  inside?: boolean;
}

export interface Stage {
  id: StageId;
  name: string;
  // What happens, at examination depth.
  does: string;
  // What is tested or looked for at this stage.
  checks: string;
  // Lines on the monitor while it happens (nothing, when the screen is still dark).
  screen: readonly string[];
  failures: readonly Failure[];
}

// The boot sequence, in order.
export const stages: readonly Stage[] = [
  {
    id: 'power', name: 'Power on',
    does: 'The power button is pressed. The power supply unit changes the mains alternating current into the low-voltage direct current the parts need. When its voltages are steady it signals the motherboard, and the processor starts with the first instruction of the program kept in the ROM chip: the BIOS.',
    checks: 'That the power supply can give steady voltages. Nothing is on the screen yet; the power light comes on and the fans turn.',
    screen: [],
    failures: [
      { sign: 'Nothing happens at all: no light, no fan.', cause: 'No power is reaching the motherboard. Check the socket and the power cord, the switch on the back of the power supply, the power cable to the motherboard, then the power supply itself.', inside: true },
      { sign: 'The fans turn and the light is on, but nothing else ever happens.', cause: 'There is power but nothing to run the BIOS: the processor is missing, badly seated or dead.', inside: true },
    ],
  },
  {
    id: 'post', name: 'Power-on self-test (POST)',
    does: 'The BIOS tests the hardware before anything is loaded. This is the power-on self-test. It is a program in ROM, so it is there even when the hard disk is empty.',
    checks: 'The processor, the memory (RAM), the display adapter, the keyboard and that the drives answer. Many computers give one short beep when the test is passed.',
    screen: ['Danitex BIOS  v2.4', 'Processor ............ OK', 'Memory test: 8192 MB .. OK', 'Keyboard ............. detected', 'Hard disk ............ detected', 'Press DEL to enter Setup'],
    failures: [
      { sign: 'A pattern of beeps and a blank screen.', cause: 'The self-test failed before the display could be used. Most often the RAM is missing or not pushed fully into its slot.', inside: true },
      { sign: '"Keyboard error" or "No keyboard detected" on the screen.', cause: 'The keyboard is not plugged in, or a key is stuck down.' },
      { sign: 'It starts, then switches itself off after a few seconds.', cause: 'The processor is overheating: the heat sink or its fan is missing or not working.', inside: true },
    ],
  },
  {
    id: 'firmware', name: 'The BIOS finds the boot device',
    does: 'The BIOS reads its settings (date, time, boot order) from the CMOS memory, which a small battery keeps alive. Then it goes down the boot order, device by device, looking for one that holds a boot record. A newer computer has UEFI in place of BIOS; it does the same job.',
    checks: 'Each device in the boot order, in turn, for a boot record. The first device that has one is the boot device.',
    screen: ['Reading settings from CMOS', 'Boot order: 1 Hard disk  2 USB drive  3 DVD drive', 'Boot device: Hard disk'],
    failures: [
      { sign: '"No boot device found" or "Insert boot disk and press any key".', cause: 'No device in the boot order has a boot record: the hard disk is missing, its data or power cable is off, or it is not in the boot order.', inside: true },
      { sign: '"Non-system disk or disk error".', cause: 'On an older computer: a flash drive or disc with no operating system is ahead of the hard disk in the boot order. Remove it, or put the hard disk first.' },
      { sign: 'The date and time are wrong at every start, or "CMOS checksum error".', cause: 'The CMOS battery is flat, so the settings are lost each time the power goes off. Replace the battery.' },
    ],
  },
  {
    id: 'loader', name: 'The boot loader runs',
    does: 'The BIOS copies the boot record from the boot device into RAM and hands over to it. The boot record holds a small program, the bootstrap loader, whose one job is to find the operating system on the disk and start loading it.',
    checks: 'That the operating system\'s files are where the loader expects them.',
    screen: ['Boot device: Hard disk', 'Starting the operating system…'],
    failures: [
      { sign: '"Operating system not found" or "Missing operating system".', cause: 'The disk was found and has a boot record, but the loader cannot find the operating system: it was never installed, or its start-up files are damaged or deleted.' },
    ],
  },
  {
    id: 'os', name: 'The operating system loads',
    does: 'The main part of the operating system, the kernel, is copied from the hard disk into RAM and takes control. It loads the device drivers and starts the system\'s services. This is what booting means: loading the operating system into main memory.',
    checks: 'That each system file and driver can be read and started.',
    screen: ['▚▞  Operating system', 'Loading…'],
    failures: [
      { sign: 'It stops at the logo, restarts again and again, or shows an error screen while loading.', cause: 'A system file or a driver is damaged, or the hard disk is failing. Start in safe mode, repair or reinstall the operating system; check the disk.' },
    ],
  },
  {
    id: 'login', name: 'Log in',
    does: 'The operating system asks who is using the computer. The user name and password are checked (authentication). Then the user\'s own desktop, settings and start-up programs are loaded, and the computer is ready for use.',
    checks: 'The user name and password against the accounts on the computer.',
    screen: ['Ada', 'Password: ••••••••'],
    failures: [
      { sign: '"The password is incorrect".', cause: 'A wrong password, often because Caps Lock is on: passwords are case sensitive.' },
    ],
  },
];

export const stageOf = (id: StageId) => stages.find((s) => s.id === id) as Stage;
export const rightOrder: readonly StageId[] = stages.map((s) => s.id);

// Is this the boot sequence?
export function orderRight(order: readonly StageId[]): boolean {
  return order.length === rightOrder.length && order.every((s, i) => s === rightOrder[i]);
}

// The stages mixed up, never already in order.
export function jumbled(seed: number): StageId[] {
  for (let i = 0; ; i++) {
    const order = shuffled(rightOrder, seed + i);
    if (!orderRight(order)) return order;
  }
}

export function moved<T>(list: readonly T[], from: number, by: -1 | 1): T[] {
  const to = from + by;
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[from], next[to]] = [next[to] as T, next[from] as T];
  return next;
}

// ------------------------------------------------------------ cold and warm

export const coldBoot = 'A cold boot (hard boot) starts the computer from completely off, by the power button. Every stage runs, with the full power-on self-test.';
export const warmBoot = 'A warm boot (soft boot) restarts a computer that is already on, without cutting its power: Restart on the Start menu, Ctrl + Alt + Del, or the reset button. The power stays on, so the first stage is skipped, and the self-test is shortened or left out.';

// ------------------------------------------------------------ the BIOS setup

export type Device = 'hdd' | 'usb' | 'dvd' | 'net';
export const deviceName: Record<Device, string> = { hdd: 'Hard disk', usb: 'USB drive', dvd: 'DVD drive', net: 'Network' };

// What is in, or on, each device of the computer being set up.
export interface Machine {
  hdd: 'os' | 'blank';
  usb: 'none' | 'installer' | 'data';
  dvd: 'none' | 'rescue' | 'music';
}

export interface Bios {
  // The order as it is on the setup screen now, and as it was last saved in CMOS.
  order: readonly Device[];
  saved: readonly Device[];
  // The highlighted line.
  cursor: number;
  // True while the setup program is on the screen.
  open: boolean;
}

export interface BiosWorld { machine: Machine; bios: Bios }

export const factoryOrder: readonly Device[] = ['hdd', 'dvd', 'usb', 'net'];

export function biosOf(order: readonly Device[] = factoryOrder): Bios {
  return { order, saved: order, cursor: 0, open: true };
}

export type BiosKey = 'up' | 'down' | 'raise' | 'lower' | 'save' | 'exit' | 'enter';

// One key on the setup screen. The arrows move the highlight; + and −
// move the highlighted device up and down the order; F10 saves to CMOS
// and leaves; Esc leaves and forgets the changes.
export function press(b: Bios, key: BiosKey): Bios {
  if (!b.open) return key === 'enter' ? { ...b, open: true, cursor: 0 } : b;
  const last = b.order.length - 1;
  switch (key) {
    case 'up': return { ...b, cursor: Math.max(0, b.cursor - 1) };
    case 'down': return { ...b, cursor: Math.min(last, b.cursor + 1) };
    case 'raise': return b.cursor === 0 ? b : { ...b, order: moved(b.order, b.cursor, -1), cursor: b.cursor - 1 };
    case 'lower': return b.cursor === last ? b : { ...b, order: moved(b.order, b.cursor, 1), cursor: b.cursor + 1 };
    case 'save': return { ...b, saved: b.order, open: false };
    case 'exit': return { ...b, order: b.saved, open: false };
    case 'enter': return b;
  }
}

export interface Tried { device: Device; found: boolean; says: string }
export interface BootResult { device: Device | null; tried: Tried[]; says: string }

function look(m: Machine, d: Device): Tried {
  switch (d) {
    case 'hdd': return m.hdd === 'os'
      ? { device: d, found: true, says: 'Hard disk: boot record found.' }
      : { device: d, found: false, says: 'Hard disk: no boot record (the disk is blank).' };
    case 'usb':
      if (m.usb === 'installer') return { device: d, found: true, says: 'USB drive: boot record found.' };
      return { device: d, found: false, says: m.usb === 'data' ? 'USB drive: no boot record (it holds only documents).' : 'USB drive: nothing plugged in.' };
    case 'dvd':
      if (m.dvd === 'rescue') return { device: d, found: true, says: 'DVD drive: boot record found.' };
      return { device: d, found: false, says: m.dvd === 'music' ? 'DVD drive: no boot record (a music disc).' : 'DVD drive: no disc.' };
    case 'net': return { device: d, found: false, says: 'Network: no boot server answered.' };
  }
}

// What the computer starts from: the first device in the order that has a
// boot record. (A device without one is passed over, as present-day
// computers do; some older ones stop there with "Non-system disk".)
export function bootFrom(m: Machine, order: readonly Device[]): BootResult {
  const tried: Tried[] = [];
  for (const d of order) {
    const t = look(m, d);
    tried.push(t);
    if (!t.found) continue;
    const says = d === 'hdd' ? 'The operating system on the hard disk starts.'
      : d === 'usb' ? 'The installer on the USB drive starts.'
        : 'The rescue disc in the DVD drive starts.';
    return { device: d, tried, says };
  }
  return { device: null, tried, says: 'No boot device found. Insert a boot disk and press any key.' };
}

const boots = (device: Device, says: string) => ({ says, met: (w: BiosWorld) => !w.bios.open && bootFrom(w.machine, w.bios.saved).device === device });
const savedCond = { says: 'The change is saved and the setup program is closed', met: (w: BiosWorld) => !w.bios.open };
const world = (machine: Machine, order: readonly Device[] = factoryOrder) => () => ({ machine, bios: biosOf(order) });
const keysHow = [
  'The boot order is the list on the screen: the computer tries device 1 first, then 2, and so on.',
  'Move the highlight with ↑ and ↓ to the device you want.',
  'Press + to move it up the order, − to move it down.',
  'Press F10 to save the change and leave. Esc leaves without saving, and the old order stays.',
];

export const biosTasks: readonly LabTask<BiosWorld>[] = [
  {
    id: 'usb-first', title: 'Start from a USB drive',
    ask: 'The operating system is to be installed from the USB flash drive that is plugged in. Set the computer to start from the USB drive.',
    start: world({ hdd: 'os', usb: 'installer', dvd: 'none' }),
    conditions: [boots('usb', 'The computer starts from the USB drive'), savedCond],
    how: keysHow,
  },
  {
    id: 'hdd-first', title: 'Back to the hard disk',
    ask: 'The installation is finished, but the installer opens again at every start because the USB drive is still first. Without unplugging anything, make the computer start from its hard disk.',
    start: world({ hdd: 'os', usb: 'installer', dvd: 'none' }, ['usb', 'hdd', 'dvd', 'net']),
    conditions: [boots('hdd', 'The computer starts from the hard disk'), savedCond],
    how: keysHow,
  },
  {
    id: 'dvd-first', title: 'Start from a rescue disc',
    ask: 'The operating system on the hard disk is damaged. A rescue disc is in the DVD drive. Make the computer start from the disc.',
    start: world({ hdd: 'os', usb: 'data', dvd: 'rescue' }, ['hdd', 'usb', 'net', 'dvd']),
    conditions: [boots('dvd', 'The computer starts from the DVD drive'), savedCond],
    how: keysHow,
  },
];

// Not met in practice: for the mastery check.
export const biosCheckTasks: readonly LabTask<BiosWorld>[] = [
  {
    id: 'check-usb', title: 'BIOS setup',
    ask: 'A technician has brought an installer on a USB flash drive. A rescue disc has also been left in the DVD drive. Set this computer to start from the USB drive.',
    start: world({ hdd: 'os', usb: 'installer', dvd: 'rescue' }, ['hdd', 'net', 'dvd', 'usb']),
    conditions: [boots('usb', 'The computer starts from the USB drive'), savedCond],
    how: [],
  },
  {
    id: 'check-hdd', title: 'BIOS setup',
    ask: 'This computer keeps starting from a rescue disc that is stuck in its DVD drive. Set it to start from the hard disk.',
    start: world({ hdd: 'os', usb: 'data', dvd: 'rescue' }, ['dvd', 'net', 'usb', 'hdd']),
    conditions: [boots('hdd', 'The computer starts from the hard disk'), savedCond],
    how: [],
  },
];

// ------------------------------------------------------------ questions

export interface Option { value: string; label: string }
export interface Question {
  id: string;
  kind: 'fault' | 'action' | 'boot';
  ask: string;
  answer: string;
  // Why, shown after answering in practice and for a miss in the check.
  why: string;
}

export const stageOptions: readonly Option[] = stages.map((s) => ({ value: s.id, label: s.name }));
export const actionOptions: readonly Option[] = [
  { value: 'shutdown', label: 'Shut down' }, { value: 'restart', label: 'Restart' }, { value: 'sleep', label: 'Sleep' },
  { value: 'signout', label: 'Sign out (log off)' }, { value: 'hold', label: 'Hold the power button down' },
];
export const bootOptions: readonly Option[] = [{ value: 'cold', label: 'Cold boot' }, { value: 'warm', label: 'Warm boot' }];

export const optionsOf = (q: Question): readonly Option[] => (q.kind === 'fault' ? stageOptions : q.kind === 'action' ? actionOptions : bootOptions);
export const lead: Record<Question['kind'], string> = {
  fault: 'At which stage of booting has it stopped?',
  action: 'What should be done?',
  boot: 'Is this a cold boot or a warm boot?',
};

export const questions: readonly Question[] = [
  { id: 'f-dead', kind: 'fault', ask: 'The power button is pressed. No light comes on and no fan turns.', answer: 'power',
    why: 'Nothing has power. The fault is before the self-test: the socket, the cord, the power supply or its cable to the motherboard.' },
  { id: 'f-beeps', kind: 'fault', ask: 'The power light is on and the fans turn. The screen stays black and the computer gives a pattern of beeps.', answer: 'post',
    why: 'Beeps with a blank screen are the power-on self-test reporting a failure, most often the RAM.' },
  { id: 'f-keyboard', kind: 'fault', ask: 'A few lines of text appear, then "Keyboard error. Press F1 to continue".', answer: 'post',
    why: 'The keyboard is one of the things the power-on self-test checks.' },
  { id: 'f-noboot', kind: 'fault', ask: 'The memory is counted and passes. Then the screen says "No boot device found".', answer: 'firmware',
    why: 'The self-test passed. The BIOS went down the boot order and found no device with a boot record.' },
  { id: 'f-date', kind: 'fault', ask: 'At every start the computer says "CMOS checksum error" and the date has gone back to the year 2000.', answer: 'firmware',
    why: 'The BIOS could not read its saved settings: the CMOS battery is flat.' },
  { id: 'f-missing', kind: 'fault', ask: 'The hard disk is detected and chosen as the boot device. Then: "Operating system not found".', answer: 'loader',
    why: 'The boot device was found, but the bootstrap loader could not find an operating system on it to load.' },
  { id: 'f-logo', kind: 'fault', ask: 'The operating system\'s logo appears, the dots circle for a long time, and the computer restarts. This repeats.', answer: 'os',
    why: 'The loader did its job. The operating system itself fails while loading: a damaged system file or driver, or a failing disk.' },
  { id: 'f-password', kind: 'fault', ask: 'The user\'s name is shown with a box under it. Whatever is typed, the computer answers "The password is incorrect".', answer: 'login',
    why: 'The operating system has loaded. It is the log-in that fails: check Caps Lock, since passwords are case sensitive.' },

  { id: 'a-day', kind: 'action', ask: 'It is the end of the school day. The work is saved and nobody will use the computer until tomorrow.', answer: 'shutdown',
    why: 'Shut down closes every program, lets the operating system finish writing to the disk, then cuts the power.' },
  { id: 'a-install', kind: 'action', ask: 'A program has just been installed. A message says the computer must be started again before the program can be used. You want to go on working.', answer: 'restart',
    why: 'Restart closes everything and boots again without switching the power off: a warm boot.' },
  { id: 'a-break', kind: 'action', ask: 'You are leaving for a ten-minute break and want your open documents back the moment you return.', answer: 'sleep',
    why: 'Sleep keeps the work in RAM on a little power and wakes in seconds. (Save first: if the power fails, RAM is lost.)' },
  { id: 'a-frozen', kind: 'action', ask: 'The computer has frozen. The pointer does not move and no key does anything, even after several minutes of waiting.', answer: 'hold',
    why: 'Holding the power button for about five seconds cuts the power. It is the last resort: unsaved work is lost and files can be damaged.' },
  { id: 'a-nextuser', kind: 'action', ask: 'You have finished. Another student is waiting to use the same computer with her own account, straight away.', answer: 'signout',
    why: 'Signing out closes your programs and returns to the log-in screen without switching the computer off.' },
  { id: 'a-ups', kind: 'action', ask: 'The mains has failed and the UPS is beeping: its battery will last a few minutes. Your work is saved.', answer: 'shutdown',
    why: 'A UPS gives time to shut down properly. If the battery runs out first, the computer loses power as if the plug were pulled.' },
  { id: 'a-update', kind: 'action', ask: 'Updates have been installed and will take effect the next time the computer starts. You want them now, and then to carry on.', answer: 'restart',
    why: 'Restart shuts the operating system down and loads it again at once.' },

  { id: 'b-morning', kind: 'boot', ask: 'The computer has been off all night. In the morning its power button is pressed.', answer: 'cold',
    why: 'It starts from completely off, so every stage runs, with the full self-test.' },
  { id: 'b-restart', kind: 'boot', ask: 'Restart is chosen from the Start menu.', answer: 'warm',
    why: 'The power is never cut: the operating system is closed and loaded again.' },
  { id: 'b-cad', kind: 'boot', ask: 'A program hangs. The user presses Ctrl + Alt + Del and chooses Restart.', answer: 'warm',
    why: 'Restarting a running computer from the keyboard is a warm boot.' },
  { id: 'b-powercut', kind: 'boot', ask: 'The mains fails and the computer goes off. When the power returns it is switched on.', answer: 'cold',
    why: 'The computer was without power, so it starts from off.' },
  { id: 'b-reset', kind: 'boot', ask: 'The small reset button on the front of the system unit is pressed while the computer is running.', answer: 'warm',
    why: 'The reset button restarts the computer without switching its power off.' },
];

export const isRight = (q: Question, chosen: string | undefined) => chosen === q.answer;
export const answerLabel = (q: Question) => optionsOf(q).find((o) => o.value === q.answer)?.label ?? '';

// A round: so many of each kind, not the same ones every time.
export function round(seed: number, faults: number, actions: number, kinds: number): Question[] {
  const of = (kind: Question['kind'], n: number, s: number) => shuffled(questions.filter((q) => q.kind === kind), s).slice(0, n);
  const next = rng(seed);
  const a = Math.floor(next() * 1e6);
  return [...of('fault', faults, a), ...of('action', actions, a + 1), ...of('boot', kinds, a + 2)];
}
