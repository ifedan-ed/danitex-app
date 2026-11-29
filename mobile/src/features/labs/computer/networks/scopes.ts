// Copied from web/src/complabs/networks/scopes.ts; keep the two in step.
// LAN, MAN, WAN and PAN: networks told apart by the area they cover, as
// the papers ask. A network of one's own cannot be built across a city on
// a desk, so these are judged from described networks: each is answered
// with its kind, and a wrong answer is put right with the reason.
import { shuffled } from '../random';

export type Scope = 'PAN' | 'LAN' | 'MAN' | 'WAN';
export const scopeOrder: readonly Scope[] = ['PAN', 'LAN', 'MAN', 'WAN'];

export const scopeInfo: Record<Scope, { name: string; says: string }> = {
  PAN: { name: 'Personal area network', says: 'A PAN (personal area network) is the few metres around one person: a phone, a watch, an earpiece, usually joined by Bluetooth.' },
  LAN: { name: 'Local area network', says: 'A LAN (local area network) covers one room, building or site, and the organisation owns all of its cabling.' },
  MAN: { name: 'Metropolitan area network', says: 'A MAN (metropolitan area network) covers a town or city: larger than one site, smaller than a country.' },
  WAN: { name: 'Wide area network', says: 'A WAN (wide area network) covers a country or the world, over lines leased from carriers, satellites or the internet.' },
};

export interface ScopeItem { id: string; says: string; scope: Scope }

export const scopeItems: readonly ScopeItem[] = [
  { id: 'lan-room', scope: 'LAN', says: 'Thirty computers in a school\'s computer room, joined to one switch.' },
  { id: 'lan-office', scope: 'LAN', says: 'The computers and printers in the offices of one building.' },
  { id: 'lan-cafe', scope: 'LAN', says: 'A cybercafé\'s twenty computers sharing one printer and one internet line.' },
  { id: 'man-gov', scope: 'MAN', says: 'A state government\'s ministries in different parts of its capital city, joined by fibre laid under the city\'s roads.' },
  { id: 'man-uni', scope: 'MAN', says: 'A university\'s three campuses in different parts of the same city, joined into one network.' },
  { id: 'man-cable', scope: 'MAN', says: 'A cable television and broadband company\'s network covering one city and its suburbs.' },
  { id: 'wan-bank', scope: 'WAN', says: 'A bank\'s branches in Lagos, Abuja and Kano, joined so that a customer can be served at any of them.' },
  { id: 'wan-internet', scope: 'WAN', says: 'The internet.' },
  { id: 'wan-company', scope: 'WAN', says: 'An oil company\'s offices in Port Harcourt and in London sharing one database.' },
  { id: 'pan-earpiece', scope: 'PAN', says: 'A phone joined by Bluetooth to the wireless earpiece and the smartwatch its owner is wearing.' },
  { id: 'pan-laptop', scope: 'PAN', says: 'A laptop sending a photo by Bluetooth to the phone lying beside it.' },
  { id: 'pan-mouse', scope: 'PAN', says: 'A Bluetooth mouse and keyboard joined to one person\'s laptop.' },
];

export const itemOf = (id: string): ScopeItem => scopeItems.find((i) => i.id === id) as ScopeItem;

// A round of questions and what has been answered.
export interface Quiz { items: readonly string[]; answers: Readonly<Record<string, Scope>> }

export const quizOf = (items: readonly string[]): Quiz => ({ items, answers: {} });

export const answer = (q: Quiz, id: string, scope: Scope): Quiz => ({ ...q, answers: { ...q.answers, [id]: scope } });

export const rightIn = (q: Quiz, id: string): boolean => q.answers[id] === itemOf(id).scope;

// `count` questions, at least one of each kind when there are four or more,
// in an order of their own: the same seed gives the same round.
export function quizRound(seed: number, count: number): Quiz {
  const one = scopeOrder.map((s, k) => shuffled(scopeItems.filter((i) => i.scope === s), seed + 31 * k)[0] as ScopeItem);
  const rest = shuffled(scopeItems.filter((i) => !one.includes(i)), seed + 7).slice(0, Math.max(0, count - one.length));
  return quizOf(shuffled([...one.slice(0, count), ...rest], seed + 11).map((i) => i.id));
}
