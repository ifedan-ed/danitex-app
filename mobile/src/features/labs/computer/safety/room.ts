// Copied from web/src/complabs/safety/room.ts; keep the two in step.
// The computer room: how the computers get their power, the sockets, the
// cooling, dust, food and drink, the fire extinguisher, the cables and the
// windows; each choice checked against the rule and its reason. No React
// here: the screen and the tests share these rules.

import type { Cond, LabTask } from '../task';

// What the computers' power goes through, from the wall to the computer.
export type Power = 'wall' | 'stabiliser' | 'ups' | 'stabiliser-ups';
export type Cooling = 'ac' | 'fan-open' | 'none';
export type Extinguisher = 'none' | 'water' | 'foam' | 'co2';

export interface Room {
  power: Power;
  // Extension boards plugged one into another, many plugs on one wall socket.
  chained: boolean;
  cooling: Cooling;
  covers: boolean; // dust covers on the computers when the room is closed
  food: boolean; // food and drink on the desks
  extinguisher: Extinguisher;
  trunking: boolean; // cables run along the walls in trunking, not across the floor
  blinds: boolean; // blinds on the windows against glare
}

export const powerLabel: Record<Power, string> = {
  wall: 'Mains → computers', stabiliser: 'Mains → stabiliser → computers', ups: 'Mains → UPS → computers', 'stabiliser-ups': 'Mains → stabiliser → UPS → computers',
};
export const coolingLabel: Record<Cooling, string> = { ac: 'Air conditioner, windows shut', 'fan-open': 'Fan, windows open', none: 'Nothing, windows shut' };
export const extinguisherLabel: Record<Extinguisher, string> = { none: 'None', water: 'Water', foam: 'Foam', co2: 'Carbon dioxide (CO₂)' };

export type RoomRuleId = 'power' | 'sockets' | 'cooling' | 'covers' | 'food' | 'fire' | 'cables' | 'glare';

export interface RoomRule {
  id: RoomRuleId;
  says: string;
  met: (r: Room) => boolean;
  // Why, said when the rule is broken: what goes wrong.
  why: (r: Room) => string;
}

export const roomRules: readonly RoomRule[] = [
  {
    id: 'power', says: 'Power through a stabiliser and then a UPS',
    met: (r) => r.power === 'stabiliser-ups',
    why: (r) => (r.power === 'wall' ? 'Straight from the mains, a surge can burn out a power supply, and a power cut switches the computers off at once: unsaved work is lost and files can be damaged.'
      : r.power === 'stabiliser' ? 'The stabiliser steadies the voltage, but when the power fails the computers go off at once: there is no battery to let them be saved and shut down.'
        : r.power === 'ups' ? 'The UPS carries the computers through a cut, but the mains here rises and falls: a stabiliser (AVR) before it keeps the voltage steady, so the UPS is not worn out switching to its battery.'
          : ''),
  },
  {
    id: 'sockets', says: 'Sockets not overloaded: no extension board plugged into another',
    met: (r) => !r.chained,
    why: () => 'Extension boards plugged into one another draw too much current through one wall socket: it overheats and can start a fire.',
  },
  {
    id: 'cooling', says: 'Cool and dust-free: air conditioning, windows shut',
    met: (r) => r.cooling === 'ac',
    why: (r) => (r.cooling === 'fan-open' ? 'Open windows let in dust, which clogs the fans and vents so the computers overheat.' : 'With no cooling the room grows hot: computers overheat, hang and wear out sooner.'),
  },
  {
    id: 'covers', says: 'Dust covers on the computers when the room is closed',
    met: (r) => r.covers,
    why: () => 'Dust settles in keyboards and vents overnight. (Covers go on only once a computer is shut down and cool.)',
  },
  {
    id: 'food', says: 'No food or drink on the desks',
    met: (r) => !r.food,
    why: () => 'Crumbs jam keyboards, and a spilt drink on a keyboard or a socket damages it and can give an electric shock.',
  },
  {
    id: 'fire', says: 'A carbon dioxide (CO₂) fire extinguisher',
    met: (r) => r.extinguisher === 'co2',
    why: (r) => (r.extinguisher === 'none' ? 'An electrical fire must be put out at once, with the right extinguisher at hand.'
      : `${r.extinguisher === 'water' ? 'Water' : 'Foam has water in it, which'} conducts electricity: on a live electrical fire it can kill the person using it. CO₂ does not conduct and leaves nothing behind to damage the computers.`),
  },
  {
    id: 'cables', says: 'Cables run along the walls in trunking',
    met: (r) => r.trunking,
    why: () => 'Cables across the floor trip people, and are trodden on and pulled until they break.',
  },
  {
    id: 'glare', says: 'Blinds on the windows against glare',
    met: (r) => r.blinds,
    why: () => 'Sunlight on the screens makes glare: eye strain and headaches.',
  },
];

const roomRuleOf = (id: RoomRuleId) => roomRules.find((x) => x.id === id) as RoomRule;
export const roomCond = (id: RoomRuleId): Cond<Room> => ({ says: roomRuleOf(id).says, met: roomRuleOf(id).met });
const allRoomConds = roomRules.map((x) => roomCond(x.id));

export function roomFaults(r: Room): { id: RoomRuleId; says: string; why: string }[] {
  return roomRules.filter((x) => !x.met(r)).map((x) => ({ id: x.id, says: x.says, why: x.why(r) }));
}

export const goodRoom: Room = { power: 'stabiliser-ups', chained: false, cooling: 'ac', covers: true, food: false, extinguisher: 'co2', trunking: true, blinds: true };
export const untidyRoom: Room = { power: 'wall', chained: true, cooling: 'fan-open', covers: false, food: true, extinguisher: 'water', trunking: false, blinds: false };
const room = (change: Partial<Room>): Room => ({ ...goodRoom, ...change });

export const roomGuided: readonly LabTask<Room>[] = [
  {
    id: 'r-power', title: 'Power', ask: 'The mains in this school rises and falls, and fails several times a day. Give the computers power they can rely on.',
    start: () => room({ power: 'wall' }), conditions: [roomCond('power')],
    how: ['A stabiliser (automatic voltage regulator, AVR) keeps the voltage steady.', 'A UPS (uninterruptible power supply) runs the computers from its battery when the mains fails: long enough to save and shut down.', 'Choose Mains → stabiliser → UPS → computers.'],
  },
  {
    id: 'r-sockets', title: 'Sockets and cables', ask: 'Unchain the extension boards, and get the cables off the floor.',
    start: () => room({ chained: true, trunking: false }), conditions: [roomCond('sockets'), roomCond('cables')],
    how: ['Give each extension board its own wall socket.', 'Run the cables along the walls in trunking.'],
  },
  {
    id: 'r-air', title: 'Heat, dust, food', ask: 'Close the room for the night: cool, free of dust, and with nothing to spill.',
    start: () => room({ cooling: 'fan-open', covers: false, food: true }), conditions: [roomCond('cooling'), roomCond('covers'), roomCond('food')],
    how: ['Cooling: the air conditioner, with the windows shut against dust.', 'Dust covers on.', 'Clear the food and drinks away: none is allowed in a computer room.'],
  },
  {
    id: 'r-fire', title: 'Fire and glare', ask: 'Hang the right fire extinguisher for a room of computers, and stop the sun\'s glare on the screens.',
    start: () => room({ extinguisher: 'water', blinds: false }), conditions: [roomCond('fire'), roomCond('glare')],
    how: ['Carbon dioxide (CO₂): it does not conduct electricity and leaves nothing behind. Never water or foam on electrical equipment.', 'Draw the blinds.'],
  },
];

export const roomPractice: readonly LabTask<Room>[] = [
  {
    id: 'r-whole', title: 'The whole room', ask: 'This is the school\'s computer room at the end of the day. Put everything right before it is locked.',
    start: () => ({ ...untidyRoom }), conditions: allRoomConds,
    how: ['Power, sockets, cooling, covers, food, extinguisher, cables, blinds: eight things.'],
  },
];

export const roomMastery: readonly LabTask<Room>[] = [
  {
    id: 'r-m1', title: 'The computer room', ask: 'The new computer room is to be locked for the night. Make it safe for the computers and for the people who use it.',
    start: () => room({ power: 'ups', chained: true, covers: false, food: true, extinguisher: 'foam', blinds: false }), conditions: allRoomConds, how: [],
  },
  {
    id: 'r-m2', title: 'The computer room', ask: 'The computer room is to be locked for the night. Make it safe for the computers and for the people who use it.',
    start: () => room({ power: 'stabiliser', cooling: 'none', trunking: false, extinguisher: 'water', food: true }), conditions: allRoomConds, how: [],
  },
  {
    id: 'r-m3', title: 'The computer room', ask: 'The computer room is to be locked for the night. Make it safe for the computers and for the people who use it.',
    start: () => ({ ...untidyRoom, power: 'ups', extinguisher: 'none', blinds: true }), conditions: allRoomConds, how: [],
  },
];
