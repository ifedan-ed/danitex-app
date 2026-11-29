// Copied from web/src/complabs/networks/tasks.ts; keep the two in step.
// The networks lab's tasks (docs/computer-labs.md, Networks). A task is an
// instruction and conditions on the network at the end: the devices on
// the desk, how they are joined and by what, the topology, and who can
// reach whom (net.ts). A fault-finding task is also marked on what was
// left alone, so that mending one cable by re-laying them all, or by
// replacing cables until it works, does not pass.
import { rng } from '../random';
import type { Cond, LabTask } from '../task';
import {
  addDevice, areaOf, between, byName, emptyNet, join, linkOf, reaches, shapes,
  type Area, type Device, type DeviceKind, type Medium, type Net, type ShapeKind,
} from './net';
import { itemOf, quizOf, quizRound, rightIn, scopeInfo, scopeOrder, type Quiz } from './scopes';

// What a task works on: the network, or a round of questions; with the
// teaching that goes with a guided move, and whether this is the mastery
// check (no topology shown, no question marked until the end).
export interface Work {
  net: Net;
  quiz?: Quiz;
  lesson?: readonly string[];
  exam?: boolean;
}

export type NetTask = LabTask<Work>;

// ---- Building a start ----------------------------------------------------

type Spec = readonly [kind: DeviceKind, x: number, y: number, name?: string];
type Wire = readonly [a: number, b: number, medium: Medium, fault?: 'broken'];

const ok = (r: Net | string): Net => { if (typeof r === 'string') throw new Error(r); return r; };

// A network laid as a real one would be, through the same rules a learner
// meets (so a start can never hold a link that does not fit), with names
// given where the lab's own would read badly (Router 1 … Router 4).
function laid(specs: readonly Spec[], wires: readonly Wire[] = [], extra: { terminators?: number[]; off?: number[]; areas?: readonly Area[]; apart?: number } = {}): Net {
  let net = emptyNet(extra.areas, extra.apart);
  for (const [kind, x, y, name] of specs) {
    net = ok(addDevice(net, kind, x, y));
    if (name) net = { ...net, devices: net.devices.map((d, i) => (i === net.devices.length - 1 ? { ...d, name } : d)) };
  }
  const id = (i: number) => (net.devices[i] as Device).id;
  for (const [a, b, medium] of wires) net = ok(join(net, id(a), id(b), medium));
  const broken = new Set(wires.map((w, i) => (w[3] === 'broken' ? net.links[i]?.id : undefined)).filter(Boolean));
  return {
    ...net,
    links: net.links.map((l) => (broken.has(l.id) ? { ...l, broken: true } : l)),
    devices: net.devices.map((d, i) => ({ ...d, ...(extra.terminators?.includes(i) ? { terminator: true } : {}), ...(extra.off?.includes(i) ? { off: true } : {}) })),
  };
}

const work = (net: Net, lesson?: readonly string[]): (() => Work) => () => ({ net, ...(lesson ? { lesson } : {}) });

// ---- Conditions ------------------------------------------------------------

const ofKind = (net: Net, kind: DeviceKind) => net.devices.filter((d) => d.kind === kind);
const count = (net: Net, kind: DeviceKind) => ofKind(net, kind).length;
// The one device of a kind, when there is exactly one.
const only = (net: Net, kind: DeviceKind) => { const all = ofKind(net, kind); return all.length === 1 ? all[0] : undefined; };
// Joined by a link that is not cut, of the medium asked for.
const joined = (net: Net, a: Device | undefined, b: Device | undefined, medium?: Medium | readonly Medium[]) => {
  if (!a || !b) return false;
  const l = between(net, a.id, b.id);
  return Boolean(l && !l.cut && (!medium || (typeof medium === 'string' ? l.medium === medium : medium.includes(l.medium))));
};
const reach = (net: Net, a: Device | undefined, b: Device | undefined) => Boolean(a && b && reaches(net, a.id, b.id));
const named = (net: Net, name: string) => byName(net, name);
// Each of `from` reaches each of `to` (other than itself).
const allReach = (net: Net, from: readonly Device[], to: readonly Device[]) => from.length > 0 && to.length > 0 && from.every((a) => to.every((b) => a === b || reach(net, a, b)));
const shapeWith = (net: Net, kind: ShapeKind, members: readonly Device[]) => members.length > 0 && shapes(net).some((s) => s.kind === kind && members.every((m) => s.members.includes(m.id)));
// A packet sent since the network last changed, from one to another, that
// arrived (or did not).
const sentAfter = (net: Net, from: string, to: string, arrived: boolean) => {
  const a = named(net, from);
  const b = to === 'Internet' ? only(net, 'internet') : named(net, to);
  return Boolean(a && b && net.sent.some((s) => s.from === a.id && s.to === b.id && s.reached === arrived));
};

const cond = (says: string, met: (net: Net) => boolean): Cond<Work> => ({ says, met: (w) => met(w.net) });

const counts = (says: string, want: Partial<Record<DeviceKind, number>>) =>
  cond(says, (net) => (Object.keys(want) as DeviceKind[]).every((k) => count(net, k) === want[k]));

// Every device of these kinds is joined to the one switch, by twisted pair.
const onSwitch = (says: string, which: readonly DeviceKind[]) =>
  cond(says, (net) => { const s = only(net, 'switch'); const ds = net.devices.filter((d) => which.includes(d.kind)); return ds.length > 0 && ds.every((d) => joined(net, d, s, 'utp')); });

const starAroundSwitch = cond('The network is a star around the switch', (net) => {
  const s = only(net, 'switch');
  return Boolean(s && shapes(net).some((x) => x.kind === 'star' && x.centres?.[0] === s.id));
});

const routerAndModem = cond('The switch is joined to a router, and the router to a modem', (net) => {
  const r = only(net, 'router');
  return joined(net, only(net, 'switch'), r) && joined(net, r, only(net, 'modem'));
});

const modemOnline = cond('The modem is joined to the internet, by coaxial or fibre-optic cable', (net) => joined(net, only(net, 'modem'), only(net, 'internet'), ['coax', 'fibre']));

const kindsReach = (says: string, from: readonly DeviceKind[], to: DeviceKind | 'each-other') => cond(says, (net) => {
  const a = net.devices.filter((d) => from.includes(d.kind));
  return to === 'each-other' ? a.length > 1 && allReach(net, a, a) : allReach(net, a, ofKind(net, to));
});

// The fault-finding marks: what was sound at the start is still there, as
// it was, and no device came or went.
const soundKept = (start: Net) => cond('Every cable that was sound is still in place, not replaced', (net) =>
  start.links.filter((l) => !l.broken).every((l) => { const now = linkOf(net, l.id); return Boolean(now && !now.renewed && !now.cut); }));
const sameDevices = (start: Net) => cond('No device was added or taken away', (net) =>
  net.devices.length === start.devices.length && start.devices.every((d) => net.devices.some((x) => x.id === d.id)));

// ---- Kinds of network --------------------------------------------------------

function quizTask(id: string, title: string, quiz: Quiz, exam: boolean, lesson?: readonly string[]): NetTask {
  return {
    id, title,
    ask: 'Say what kind of network each one is: PAN, LAN, MAN or WAN.',
    start: () => ({ net: emptyNet(), quiz, ...(exam ? { exam } : {}), ...(lesson ? { lesson } : {}) }),
    conditions: quiz.items.map((q) => ({ says: itemOf(q).says, met: (w: Work) => Boolean(w.quiz && rightIn(w.quiz, q)) })),
    how: ['Ask how far the network stretches: around one person, one site, one city, or a country and beyond.', 'Who owns the cables matters too: a LAN\'s are the organisation\'s own; a WAN uses lines leased from carriers.'],
  };
}

// ---- Learn the moves -----------------------------------------------------------

const P = { a: [130, 300], b: [300, 330], c: [470, 300] } as const;
const star3 = (centre: 'switch' | 'hub') => laid([[centre, 300, 110], ['pc', ...P.a], ['pc', ...P.b], ['pc', ...P.c]], [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp']]);
const star4 = laid([['switch', 300, 200], ['pc', 110, 80], ['pc', 490, 80], ['pc', 490, 330], ['pc', 110, 330]], [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp'], [4, 0, 'utp']]);
const row4 = [['pc', 90, 210], ['pc', 230, 210], ['pc', 370, 210], ['pc', 510, 210]] as const satisfies readonly Spec[];
const bus4 = laid(row4, [[0, 1, 'coax'], [1, 2, 'coax'], [2, 3, 'coax']], { terminators: [0, 3] });
// Two buildings for a fibre run; how far apart they are is the network's
// own (`apart`), drawn between them and given in a refusal.
const blocks: readonly Area[] = [{ label: 'Block A', x: 16, y: 16, w: 268, h: 388 }, { label: 'Block B', x: 316, y: 16, w: 268, h: 388 }];

export const guided: readonly NetTask[] = [
  {
    id: 'devices', title: 'Devices on the desk',
    ask: 'Put a switch and three computers on the desk.',
    start: work(emptyNet(), [
      'A network is two or more computers joined so that they can share files, printers and an internet line, and send each other messages.',
      'A switch is the centre of a star: each computer has its own cable to one of the switch\'s ports.',
    ]),
    conditions: [counts('There is one switch on the desk', { switch: 1 }), counts('There are three computers on the desk', { pc: 3 })],
    how: ['Drag Switch from the tray onto the desk, or tap it and then tap the desk where it goes.', 'Do the same three times with Computer. They are named Computer 1, 2 and 3 as they come.', 'Drag a device to move it. Tap it to see what it is, and to remove it.'],
  },
  {
    id: 'utp', title: 'Twisted pair',
    ask: 'Join each computer to the switch with twisted-pair cable.',
    start: work(laid([['switch', 300, 110], ['pc', ...P.a], ['pc', ...P.b], ['pc', ...P.c]]), [
      'Twisted-pair cable (UTP, unshielded twisted pair) has four pairs of copper wires, each pair twisted to cancel interference. It ends in an RJ-45 plug and carries a signal about 100 m.',
      'A cable fits only a socket made for its plug. Try fibre-optic cable on a computer and read why it does not fit.',
    ]),
    conditions: [
      ...[1, 2, 3].map((n) => cond(`Computer ${n} is joined to the switch by twisted pair`, (net) => joined(net, named(net, `Computer ${n}`), only(net, 'switch'), 'utp'))),
      starAroundSwitch,
    ],
    how: ['Choose Twisted pair above the desk.', 'Drag from Computer 1 to the switch, or tap Computer 1 and then the switch.', 'Do the same for Computer 2 and Computer 3.'],
  },
  {
    id: 'switch', title: 'A packet through a switch',
    ask: 'Send a packet from Computer 1 to Computer 3.',
    start: work(star3('switch'), [
      'Data crosses a network in packets: small pieces, each carrying the address of the sender and of the receiver.',
      'A switch reads the address and sends the packet out of the receiver\'s port only. The other computers never see it.',
    ]),
    conditions: [cond('A packet from Computer 1 reached Computer 3', (net) => sentAfter(net, 'Computer 1', 'Computer 3', true))],
    how: ['Under the desk, choose From: Computer 1 and To: Computer 3.', 'Press Send and watch the cables it takes.'],
  },
  {
    id: 'hub', title: 'A hub repeats',
    ask: 'This star has a hub at its centre. Send a packet from Computer 1 to Computer 3, and watch where copies go.',
    start: work(star3('hub'), [
      'A hub does not read addresses. Every packet that comes in is repeated out of every other port, and each computer throws away what is not addressed to it.',
      'So a hub\'s network is busier, packets collide more often, and every computer can see what the others send. A switch costs more and avoids all three.',
    ]),
    conditions: [cond('A packet from Computer 1 reached Computer 3 through the hub', (net) => sentAfter(net, 'Computer 1', 'Computer 3', true))],
    how: ['Choose From: Computer 1 and To: Computer 3, and press Send.', 'A copy goes to Computer 2 as well: it is thrown away there.'],
  },
  {
    id: 'star-cut', title: 'Cut a cable in a star',
    ask: 'Cut the cable to Computer 2. Then send a packet from Computer 1 to Computer 3, and one from Computer 1 to Computer 2.',
    start: work(star4, [
      'In a star, a fault on one cable cuts off only the computer at its end, and a computer can be added or removed without stopping the others.',
      'The cost: a cable for every computer, and if the switch fails, everything on it stops.',
    ]),
    conditions: [
      cond('The cable between the switch and Computer 2 is cut', (net) => Boolean(between(net, only(net, 'switch')?.id ?? '', named(net, 'Computer 2')?.id ?? '')?.cut)),
      cond('After the cut, a packet from Computer 1 reached Computer 3', (net) => sentAfter(net, 'Computer 1', 'Computer 3', true)),
      cond('After the cut, a packet from Computer 1 to Computer 2 did not arrive', (net) => sentAfter(net, 'Computer 1', 'Computer 2', false)),
    ],
    how: ['Tap the cable between the switch and Computer 2, and choose Cut the cable.', 'Send from Computer 1 to Computer 3: it arrives.', 'Send from Computer 1 to Computer 2: it does not.'],
  },
  {
    id: 'bus', title: 'A bus',
    ask: 'Join the four computers in a bus with coaxial cable, and fit a terminator at each end.',
    start: work(laid(row4), [
      'In a bus every computer is fixed by a BNC T-connector to one coaxial cable, the backbone. A packet travels the whole cable and every computer sees it pass.',
      'A terminator at each end absorbs the signal. Without one, the signal bounces back from the open end and garbles everything.',
    ]),
    conditions: [
      cond('The four computers are on one coaxial bus', (net) => count(net, 'pc') === 4 && shapeWith(net, 'bus', ofKind(net, 'pc'))),
      cond('There is a terminator at each end of the bus', (net) => shapes(net).some((s) => s.kind === 'bus' && s.members.length === 4 && s.terminated === true)),
      cond('Computer 1 can reach Computer 4', (net) => reach(net, named(net, 'Computer 1'), named(net, 'Computer 4'))),
    ],
    how: ['Choose Coaxial, and join Computer 1 to Computer 2, 2 to 3, and 3 to 4.', 'Tap Computer 1 and choose Fit a terminator; then the same for Computer 4.', 'Send a packet from Computer 1 to Computer 4 to try it.'],
  },
  {
    id: 'bus-cut', title: 'Break the bus',
    ask: 'Cut the bus between Computer 2 and Computer 3. Then send a packet from Computer 1 to Computer 2, on the same side of the cut.',
    start: work(bus4, [
      'A bus uses the least cable and needs no switch, so it is cheap and easy to lay.',
      'But one break anywhere leaves two open ends with no terminator: the whole bus stops, on both sides of the break, and the fault is hard to find.',
    ]),
    conditions: [
      cond('The bus is cut between Computer 2 and Computer 3', (net) => Boolean(between(net, named(net, 'Computer 2')?.id ?? '', named(net, 'Computer 3')?.id ?? '')?.cut)),
      cond('After the cut, a packet from Computer 1 to Computer 2 did not arrive', (net) => sentAfter(net, 'Computer 1', 'Computer 2', false)),
    ],
    how: ['Tap the cable between Computer 2 and Computer 3, and choose Cut the cable.', 'Send from Computer 1 to Computer 2 and read why it does not arrive.'],
  },
  {
    id: 'ring', title: 'A ring',
    ask: 'Join the four computers in a ring with twisted pair. Then cut any one of its cables, and send a packet from Computer 1 to Computer 2.',
    start: work(laid([['pc', 150, 100], ['pc', 450, 100], ['pc', 450, 320], ['pc', 150, 320]]), [
      'In a ring each computer is joined to the next, and the last to the first. A packet goes one way round, each computer passing it on until it reaches the one it is addressed to. In a token ring only the computer holding the token may send, so packets never collide.',
      'One broken cable or one computer switched off stops the whole ring.',
    ]),
    conditions: [
      cond('The four computers are joined in a ring by twisted pair', (net) => shapeWith(net, 'ring', ofKind(net, 'pc')) && count(net, 'pc') === 4 && net.links.every((l) => l.medium === 'utp')),
      cond('One of the ring\'s cables is cut', (net) => net.links.some((l) => l.cut)),
      cond('After the cut, a packet from Computer 1 to Computer 2 did not arrive', (net) => sentAfter(net, 'Computer 1', 'Computer 2', false)),
    ],
    how: ['Choose Twisted pair and join Computer 1 to 2, 2 to 3, 3 to 4, and 4 to 1.', 'Send from Computer 1 to Computer 2: it goes round.', 'Tap any cable of the ring, choose Cut the cable, and send again.'],
  },
  {
    id: 'mesh', title: 'A mesh',
    ask: 'Join the four routers in a full mesh with twisted pair, each to every other. Then cut the cable between Router 1 and Router 2, and send a packet from Computer 1 to Computer 2.',
    start: work(laid([
      ['router', 190, 120, 'Router 1'], ['router', 410, 120, 'Router 2'], ['router', 410, 300, 'Router 3'], ['router', 190, 300, 'Router 4'],
      ['pc', 60, 70], ['pc', 540, 70], ['pc', 540, 360], ['pc', 60, 360],
    ], [[4, 0, 'utp'], [5, 1, 'utp'], [6, 2, 'utp'], [7, 3, 'utp']]), [
      'In a full mesh every device is joined to every other: n devices need n(n−1)/2 cables, six for four.',
      'There are many paths, so a cut cable stops nothing: the routers find another way. The cost is the cable and ports. The internet\'s routers are joined in a partial mesh.',
    ]),
    conditions: [
      cond('The four routers are joined in a full mesh: six cables', (net) => shapeWith(net, 'mesh', ofKind(net, 'router')) && count(net, 'router') === 4),
      cond('The cable between Router 1 and Router 2 is cut', (net) => Boolean(between(net, named(net, 'Router 1')?.id ?? '', named(net, 'Router 2')?.id ?? '')?.cut)),
      cond('After the cut, a packet from Computer 1 reached Computer 2', (net) => sentAfter(net, 'Computer 1', 'Computer 2', true)),
    ],
    how: ['Choose Twisted pair. Join Router 1 to Routers 2, 3 and 4; Router 2 to 3 and 4; Router 3 to 4.', 'Tap the cable between Router 1 and Router 2 and choose Cut the cable.', 'Send from Computer 1 to Computer 2 and see the way it takes.'],
  },
  {
    id: 'fibre', title: 'Fibre between buildings',
    ask: 'Join the two blocks\' switches with fibre-optic cable, then send a packet from Computer 1 to Computer 4.',
    start: work(laid([['switch', 150, 120], ['pc', 80, 300], ['pc', 220, 300], ['switch', 450, 120], ['pc', 380, 300], ['pc', 520, 300]],
      [[1, 0, 'utp'], [2, 0, 'utp'], [4, 3, 'utp'], [5, 3, 'utp']], { areas: blocks, apart: 300 }), [
      'Fibre-optic cable carries pulses of light in glass: very fast, over kilometres, untouched by electrical interference and hard to tap. It costs more and is harder to fit.',
      'Twisted pair carries a signal only about 100 m. Two stars joined in a hierarchy make a tree.',
    ]),
    conditions: [
      cond('Switch and Switch 2 are joined by fibre-optic cable', (net) => joined(net, named(net, 'Switch'), named(net, 'Switch 2'), 'fibre')),
      cond('The network is a tree: two stars joined', (net) => shapeWith(net, 'tree', [...ofKind(net, 'pc'), ...ofKind(net, 'switch')])),
      cond('A packet from Computer 1 reached Computer 4', (net) => sentAfter(net, 'Computer 1', 'Computer 4', true)),
    ],
    how: ['Choose Fibre optic and join Switch to Switch 2. (Twisted pair is refused: read why.)', 'Send from Computer 1 to Computer 4.'],
  },
  {
    id: 'wifi', title: 'Wi-Fi',
    ask: 'Put a wireless access point on the switch, and join a laptop and a phone to it by Wi-Fi. Then send a packet from Phone to Computer 1.',
    start: work(laid([['switch', 300, 110], ['pc', 120, 300], ['pc', 260, 330]], [[1, 0, 'utp'], [2, 0, 'utp']]), [
      'A wireless access point joins Wi-Fi devices to the wired network by radio. It is joined to the switch by cable.',
      'Wi-Fi needs no cable and lets devices move about, but it is slower, reaches only tens of metres indoors, and can be listened to, so it is protected by a password and encryption.',
    ]),
    conditions: [
      cond('An access point is joined to the switch by twisted pair', (net) => joined(net, only(net, 'wap'), only(net, 'switch'), 'utp')),
      cond('A laptop is joined to the access point by Wi-Fi', (net) => ofKind(net, 'laptop').some((d) => joined(net, d, only(net, 'wap'), 'wifi'))),
      cond('A phone is joined to the access point by Wi-Fi', (net) => ofKind(net, 'phone').some((d) => joined(net, d, only(net, 'wap'), 'wifi'))),
      cond('A packet from Phone reached Computer 1', (net) => sentAfter(net, 'Phone', 'Computer 1', true)),
    ],
    how: ['Drag Access point onto the desk; join it to the switch with Twisted pair.', 'Put a laptop and a phone on the desk. Choose Wi-Fi and join each to the access point.', 'Send from Phone to Computer 1.'],
  },
  {
    id: 'internet', title: 'The internet',
    ask: 'Share an internet line: a router on the switch, a modem on the router, and the modem joined to the internet. Then send a packet from Computer 1 to the internet.',
    start: work(laid([['switch', 200, 160], ['pc', 90, 330], ['pc', 300, 330], ['internet', 500, 70]], [[1, 0, 'utp'], [2, 0, 'utp']]), [
      'A router joins one network to another: here the school\'s LAN to the internet. It sends each packet the right way, and lets every computer share one line.',
      'A modem (modulator-demodulator) changes digital signals into the form the provider\'s line carries, and back. It gives one connection, which the router shares.',
    ]),
    conditions: [
      cond('A router is joined to the switch', (net) => joined(net, only(net, 'router'), only(net, 'switch'))),
      cond('A modem is joined to the router', (net) => joined(net, only(net, 'modem'), only(net, 'router'))),
      modemOnline,
      cond('A packet from Computer 1 reached the internet', (net) => sentAfter(net, 'Computer 1', 'Internet', true)),
    ],
    how: ['Put a router and a modem on the desk.', 'Join the router to the switch and the modem to the router with Twisted pair.', 'Join the modem to the internet with Coaxial or Fibre optic.', 'Send from Computer 1 to Internet. (Try the modem straight on the switch first, and read what happens.)'],
  },
  quizTask('kinds', 'LAN, MAN, WAN, PAN', quizOf(['lan-room', 'man-uni', 'wan-bank', 'pan-earpiece']), false, scopeOrder.map((s) => scopeInfo[s].says)),
];

// ---- Practise -------------------------------------------------------------------

const faultStar = laid([['switch', 300, 200], ['pc', 110, 80], ['pc', 490, 80], ['pc', 490, 340], ['pc', 110, 340], ['printer', 300, 360]],
  [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp'], [4, 0, 'utp'], [5, 0, 'utp', 'broken']]);
const modemOnSwitch = laid([['switch', 220, 210], ['pc', 80, 340], ['pc', 220, 360], ['pc', 360, 340], ['modem', 420, 110], ['internet', 520, 260], ['router', 100, 90]],
  [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp'], [4, 0, 'utp'], [4, 5, 'coax']]);

export function practice(seed: number): readonly NetTask[] {
  return [
    {
      id: 'room', title: 'A computer room',
      ask: 'Network a computer room: four computers and a printer, each joined by twisted pair to one switch.',
      start: work(emptyNet()),
      conditions: [
        counts('Four computers, a printer and a switch are on the desk', { pc: 4, printer: 1, switch: 1 }),
        onSwitch('Each computer and the printer is joined to the switch by twisted pair', ['pc', 'printer']),
        starAroundSwitch,
        kindsReach('Every computer can reach the printer', ['pc'], 'printer'),
      ],
      how: ['Put the switch, four computers and the printer on the desk.', 'Choose Twisted pair and join each one to the switch.', 'Send a packet from a computer to the printer to try it.'],
    },
    {
      id: 'office', title: 'An office online',
      ask: 'Put an office on the internet: three computers and a server on a switch, sharing one internet line through a router and a modem.',
      start: work(emptyNet()),
      conditions: [
        counts('Three computers, a server and a switch are on the desk', { pc: 3, server: 1, switch: 1 }),
        onSwitch('Each computer and the server is joined to the switch by twisted pair', ['pc', 'server']),
        routerAndModem,
        modemOnline,
        kindsReach('Every computer can reach the server', ['pc'], 'server'),
        kindsReach('Every computer can reach the internet', ['pc'], 'internet'),
      ],
      how: ['Build the star: switch, three computers and the server, by twisted pair.', 'A router on the switch, a modem on the router, by twisted pair.', 'Put the internet on the desk and join the modem to it with Coaxial or Fibre optic.'],
    },
    {
      id: 'old-lab', title: 'An old bus',
      ask: 'An old laboratory is cabled as a bus. Build it: five computers on coaxial cable, ready to work.',
      start: work(emptyNet()),
      conditions: [
        counts('There are five computers on the desk', { pc: 5 }),
        cond('All five are on one coaxial bus', (net) => count(net, 'pc') === 5 && shapeWith(net, 'bus', ofKind(net, 'pc'))),
        cond('There is a terminator at each end of the bus', (net) => shapes(net).some((s) => s.kind === 'bus' && s.terminated === true && s.members.length === 5)),
        kindsReach('Every computer can reach every other', ['pc'], 'each-other'),
      ],
      how: ['Put five computers in a row.', 'Choose Coaxial and join each to the next.', 'Fit a terminator on the first and on the last.'],
    },
    {
      id: 'fault-print', title: 'Nobody can print',
      ask: 'Nobody can print. Find the fault with packets and mend it, changing nothing that is sound.',
      start: work(faultStar),
      conditions: [kindsReach('Every computer can reach the printer', ['pc'], 'printer'), soundKept(faultStar), sameDevices(faultStar)],
      how: ['Send a packet from a computer to the printer and read where it stops.', 'Tap that cable and choose Replace the cable.', 'Send again to be sure.'],
    },
    {
      id: 'fault-modem', title: 'No internet',
      ask: 'The computers reach each other but not the internet. Find out why and put it right.',
      start: work(modemOnSwitch),
      conditions: [kindsReach('Every computer can reach the internet', ['pc'], 'internet'), sameDevices(modemOnSwitch)],
      how: ['Send a packet from a computer to Internet and read why it does not arrive.', 'Remove the cable between the switch and the modem.', 'Join the router to the switch, and the modem to the router.'],
    },
    quizTask('kinds-practice', 'Kinds of network', quizRound(seed, 5), false),
  ];
}

// ---- The mastery check ----------------------------------------------------------

const builds: readonly NetTask[] = [
  {
    id: 'm-star', title: 'Build',
    ask: 'Build a star LAN of five computers and a printer on one switch, sharing the internet through a router.',
    start: () => ({ net: emptyNet(), exam: true }),
    conditions: [
      counts('Five computers, a printer and a switch', { pc: 5, printer: 1, switch: 1 }),
      onSwitch('Each computer and the printer joined to the switch by twisted pair', ['pc', 'printer']),
      starAroundSwitch,
      routerAndModem,
      modemOnline,
      kindsReach('Every computer can reach the printer', ['pc'], 'printer'),
      kindsReach('Every computer can reach the internet', ['pc'], 'internet'),
    ],
    how: [],
  },
  {
    id: 'm-staff', title: 'Build',
    ask: 'A staff room: three computers and a printer on a switch, a wireless access point on the switch for two phones, and the internet through a router.',
    start: () => ({ net: emptyNet(), exam: true }),
    conditions: [
      counts('Three computers, a printer, two phones, a switch and an access point', { pc: 3, printer: 1, phone: 2, switch: 1, wap: 1 }),
      onSwitch('Each computer, the printer and the access point joined to the switch by twisted pair', ['pc', 'printer', 'wap']),
      cond('Both phones joined to the access point by Wi-Fi', (net) => count(net, 'phone') === 2 && ofKind(net, 'phone').every((p) => joined(net, p, only(net, 'wap'), 'wifi'))),
      routerAndModem,
      modemOnline,
      kindsReach('Every phone can reach the printer', ['phone'], 'printer'),
      kindsReach('Every computer and phone can reach the internet', ['pc', 'phone'], 'internet'),
    ],
    how: [],
  },
  {
    id: 'm-blocks', title: 'Build',
    ask: 'Two blocks, 250 m apart: in each, three computers in a star on a switch. Join the blocks so that every computer reaches every other.',
    start: () => ({ net: emptyNet(blocks, 250), exam: true }),
    conditions: [
      counts('Six computers and two switches', { pc: 6, switch: 2 }),
      cond('In each block, three computers joined by twisted pair to that block\'s switch', (net) => {
        const sw = ofKind(net, 'switch');
        return sw.length === 2 && new Set(sw.map((s) => areaOf(net, s))).size === 2 && sw.every((s) => {
          const mine = ofKind(net, 'pc').filter((p) => areaOf(net, p) === areaOf(net, s));
          return mine.length === 3 && mine.every((p) => joined(net, p, s, 'utp'));
        });
      }),
      cond('The two switches joined by fibre-optic cable', (net) => { const [a, b] = ofKind(net, 'switch'); return joined(net, a, b, 'fibre'); }),
      cond('The network is a tree: two stars joined', (net) => shapeWith(net, 'tree', [...ofKind(net, 'pc'), ...ofKind(net, 'switch')])),
      kindsReach('Every computer can reach every other', ['pc'], 'each-other'),
    ],
    how: [],
  },
  {
    id: 'm-ring', title: 'Build',
    ask: 'Build a ring of five computers, joined by twisted pair, in which every computer reaches every other.',
    start: () => ({ net: emptyNet(), exam: true }),
    conditions: [
      cond('Five computers, and nothing else', (net) => count(net, 'pc') === 5 && net.devices.length === 5),
      cond('The five joined in a ring by twisted pair', (net) => count(net, 'pc') === 5 && shapeWith(net, 'ring', ofKind(net, 'pc')) && net.links.every((l) => l.medium === 'utp')),
      kindsReach('Every computer can reach every other', ['pc'], 'each-other'),
    ],
    how: [],
  },
];

const ring5 = (fault: number) => laid([['pc', 300, 60], ['pc', 520, 180], ['pc', 440, 360], ['pc', 160, 360], ['pc', 80, 180]],
  [0, 1, 2, 3, 4].map((i): Wire => (i === fault ? [i, (i + 1) % 5, 'utp', 'broken'] : [i, (i + 1) % 5, 'utp'])));
const faultStarts = {
  server: laid([['switch', 300, 200], ['pc', 110, 80], ['pc', 490, 80], ['pc', 490, 340], ['pc', 110, 340], ['server', 300, 360]],
    [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp', 'broken'], [4, 0, 'utp'], [5, 0, 'utp']]),
  bus: laid([['pc', 70, 210], ['pc', 185, 210], ['pc', 300, 210], ['pc', 415, 210], ['pc', 530, 210]],
    [[0, 1, 'coax'], [1, 2, 'coax'], [2, 3, 'coax'], [3, 4, 'coax']], { terminators: [0] }),
  line: laid([['switch', 200, 220], ['pc', 80, 350], ['pc', 200, 370], ['pc', 320, 350], ['router', 330, 110], ['modem', 470, 110], ['internet', 500, 300]],
    [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp'], [4, 0, 'utp'], [5, 4, 'utp', 'broken'], [5, 6, 'fibre']]),
  ring: ring5(2),
  wap: laid([['switch', 220, 200], ['pc', 80, 330], ['pc', 220, 360], ['printer', 80, 90], ['wap', 420, 200], ['phone', 520, 90], ['phone', 520, 330]],
    [[1, 0, 'utp'], [2, 0, 'utp'], [3, 0, 'utp'], [4, 0, 'utp'], [5, 4, 'wifi'], [6, 4, 'wifi']], { off: [4] }),
};
const fault = (id: string, ask: string, net: Net, reached: Cond<Work>): NetTask => ({
  id, title: 'Find the fault', ask, start: () => ({ net, exam: true }), conditions: [reached, soundKept(net), sameDevices(net)], how: [],
});
const faults: readonly NetTask[] = [
  fault('m-fault-server', 'Computer 3 cannot open files on the server; the others can. Find the fault and mend it, changing nothing that is sound.', faultStarts.server,
    kindsReach('Every computer can reach the server', ['pc'], 'server')),
  fault('m-fault-bus', 'No computer on this bus can reach any other. Find the fault and mend it, changing nothing that is sound.', faultStarts.bus,
    kindsReach('Every computer can reach every other', ['pc'], 'each-other')),
  fault('m-fault-line', 'The computers reach each other but not the internet. Find the fault and mend it, changing nothing that is sound.', faultStarts.line,
    kindsReach('Every computer can reach the internet', ['pc'], 'internet')),
  fault('m-fault-ring', 'Nothing on this ring gets through. Find the fault and mend it, changing nothing that is sound.', faultStarts.ring,
    kindsReach('Every computer can reach every other', ['pc'], 'each-other')),
  fault('m-fault-wap', 'The phones cannot print; the computers can. Find the fault and put it right, changing nothing that is sound.', faultStarts.wap,
    kindsReach('Every phone can reach the printer', ['phone'], 'printer')),
];

// One network to build, one fault to find, and five networks to name,
// chosen afresh for every attempt.
export function mastery(seed: number): readonly NetTask[] {
  const next = rng(seed);
  const build = builds[Math.floor(next() * builds.length)] as NetTask;
  const find = faults[Math.floor(next() * faults.length)] as NetTask;
  return [build, find, quizTask('m-kinds', 'Kinds of network', quizRound(seed + 1, 5), true)];
}

export const allMastery = { builds, faults };
// For the tests: every start used, and the kinds of device in the tray.
export const startsForTests = { faultStar, modemOnSwitch, faultStarts, bus4, star4 };
