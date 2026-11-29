// Copied from web/src/complabs/networks/net.ts; keep the two in step.
// The network on the lab's desk (docs/computer-labs.md, Networks): devices
// with the sockets real ones have, links of four kinds, the topology read
// from how they are joined, and where a packet goes. Pure: every operation
// returns a new network, or the reason it cannot be done in the words the
// learner is shown. Nothing here knows about the screen.
//
// What is modelled, at the depth of the WAEC and NECO papers:
// - A link fits only sockets of its own kind (twisted pair: RJ-45; coaxial:
//   a computer's BNC T-connector, or the provider's line at a modem; fibre:
//   SC sockets on switches, routers, servers, modems; Wi-Fi: a device to an
//   access point). Anything else is refused with the reason.
// - A hub repeats a packet out of every port; a switch sends it out of the
//   addressed computer's port only; a router passes it between networks; a
//   modem gives one connection, which a router shares.
// - A bus is passive: one coaxial cable, a terminator at each end. Any
//   break or missing terminator leaves an open end, signals reflect, and
//   nothing on that bus gets through, on either side of the break.
// - A ring passes everything one way round, each computer passing it on,
//   so one break or one computer off stops the whole ring.
// - A star, tree or mesh is cut only where it is cut: in a mesh another
//   path is found.
// - An ordinary computer does not pass on packets meant for others (only a
//   ring makes it do so), as a real one does not.

export type DeviceKind = 'pc' | 'laptop' | 'phone' | 'printer' | 'server' | 'hub' | 'switch' | 'router' | 'modem' | 'wap' | 'internet';
export type Medium = 'utp' | 'coax' | 'fibre' | 'wifi';
// A socket, by the connector it takes. Coaxial has two that do not mate: a
// computer's BNC T-connector (the bus) and the F connector of a provider's
// line (cable broadband, at the modem and the provider's end).
export type Port = 'rj45' | 'bnc' | 'f' | 'sc' | 'wifi';

export interface Device {
  id: string;
  kind: DeviceKind;
  name: string;
  // Where it stands on the desk, in desk units (W by H).
  x: number;
  y: number;
  off?: boolean;
  // A terminator on the free side of a computer's BNC T-connector.
  terminator?: boolean;
}

export interface Link {
  id: string;
  medium: Medium;
  // The socket used at both ends (a link always joins two of one kind).
  port: Port;
  a: string;
  b: string;
  // Cut by the learner, to see who is affected: drawn cut.
  cut?: boolean;
  // A fault that does not show (a crushed cable, a bad plug), set by a
  // task for the learner to find with packets. Drawn as a sound cable.
  broken?: boolean;
  // Put in new by Replace the cable.
  renewed?: boolean;
}

// A packet sent, kept until the network next changes, so a task can ask
// for one sent after a cut or after the network is finished.
export interface Sent { from: string; to: string; reached: boolean }

// A labelled area drawn behind the devices: a building, a room.
export interface Area { label: string; x: number; y: number; w: number; h: number }

export interface Net {
  devices: readonly Device[];
  links: readonly Link[];
  // The next free number for an id.
  next: number;
  sent: readonly Sent[];
  areas?: readonly Area[];
  // How far apart the two areas are, in metres, when that matters to the
  // cable: copper does not carry a signal between buildings far apart.
  apart?: number;
}

// The desk's size in its own units; the screen scales it.
export const W = 600;
export const H = 420;
// The most devices a desk takes: room enough to see every cable.
export const MAX_DEVICES = 16;

interface KindInfo {
  name: string;
  // Computers are numbered from the first; other kinds only from the second.
  numbered?: boolean;
  ports: Partial<Record<Port, number>>;
  // Passes on packets meant for others.
  relay?: boolean;
  // Can send and receive packets of its own (a packet's From and To).
  host?: boolean;
  // Its sockets, as the learner is told when a link does not fit.
  has: string;
  // What it is for, at examination depth.
  what: string;
}

export const kinds: Record<DeviceKind, KindInfo> = {
  pc: {
    name: 'Computer', numbered: true, ports: { rj45: 2, bnc: 2 }, host: true,
    has: 'two RJ-45 sockets and a BNC T-connector',
    what: 'A desktop computer, a workstation on the network. Its network interface card (NIC) has RJ-45 sockets for twisted pair and a BNC T-connector for a coaxial bus.',
  },
  laptop: {
    name: 'Laptop', ports: { rj45: 1, wifi: 1 }, host: true,
    has: 'one RJ-45 socket and Wi-Fi',
    what: 'A portable computer. It joins by twisted pair at a desk, or by Wi-Fi anywhere an access point reaches.',
  },
  phone: {
    name: 'Phone', ports: { wifi: 1 }, host: true,
    has: 'Wi-Fi only',
    what: 'A smartphone. It has no network socket: it joins a network by radio, here Wi-Fi.',
  },
  printer: {
    name: 'Printer', ports: { rj45: 1, wifi: 1 }, host: true,
    has: 'one RJ-45 socket and Wi-Fi',
    what: 'A network printer. Every computer that can reach it can print on it, so a room needs one printer, not one for each computer.',
  },
  server: {
    name: 'Server', ports: { rj45: 2, sc: 1 }, host: true,
    has: 'two RJ-45 sockets and a fibre socket',
    what: 'A computer that serves the others, its clients: it holds shared files, a database, email or web pages.',
  },
  hub: {
    name: 'Hub', ports: { rj45: 8 }, relay: true,
    has: 'eight RJ-45 sockets',
    what: 'A centre for a star. It does not read addresses: every packet that comes in is repeated out of every other port, and each computer throws away what is not addressed to it. Cheap, but busy and not private.',
  },
  switch: {
    name: 'Switch', ports: { rj45: 8, sc: 2 }, relay: true,
    has: 'eight RJ-45 sockets and two fibre sockets',
    what: 'A centre for a star. It learns the address (MAC address) of the device on each port and sends each packet out of the addressed device\'s port only. Faster and more private than a hub.',
  },
  router: {
    name: 'Router', ports: { rj45: 4, sc: 1 }, relay: true,
    has: 'four RJ-45 sockets and a fibre socket',
    what: 'Joins one network to another, a school\'s LAN to the internet, and chooses the route each packet takes between them. It lets every computer share one internet line.',
  },
  modem: {
    name: 'Modem', ports: { rj45: 1, f: 1, sc: 1 }, relay: true,
    has: 'an RJ-45 socket for the router, and a coaxial and a fibre socket for the provider\'s line',
    what: 'A modulator-demodulator. It changes the computer\'s digital signals into the form the provider\'s line carries, and back. It gives one connection, which a router shares.',
  },
  wap: {
    name: 'Access point', ports: { rj45: 1, wifi: 8 }, relay: true,
    has: 'an RJ-45 socket for the switch, and Wi-Fi',
    what: 'A wireless access point (WAP). Joined to the switch by cable, it joins Wi-Fi devices to the wired network by radio, a few tens of metres indoors.',
  },
  internet: {
    name: 'Internet', ports: { f: 4, sc: 4 }, relay: true, host: true,
    has: 'the provider\'s coaxial and fibre lines',
    what: 'The internet: networks across the world joined together, the largest WAN. A network reaches it through an internet service provider (ISP), by a line to a modem.',
  },
};

export const trayOrder: readonly DeviceKind[] = ['pc', 'laptop', 'phone', 'printer', 'server', 'hub', 'switch', 'router', 'modem', 'wap', 'internet'];

export const media: Record<Medium, { name: string; short: string; ports: readonly Port[]; what: string }> = {
  utp: {
    name: 'twisted-pair cable (UTP)', short: 'Twisted pair', ports: ['rj45'],
    what: 'Unshielded twisted pair: four pairs of copper wires, each pair twisted to cancel interference, ending in RJ-45 plugs. Cheap and easy to fit; up to 100 m a run.',
  },
  coax: {
    name: 'coaxial cable', short: 'Coaxial', ports: ['bnc', 'f'],
    what: 'A copper core inside insulation, a braided copper shield and a jacket. Better shielded than twisted pair. With BNC connectors it makes a bus; with F connectors it brings cable broadband to a modem.',
  },
  fibre: {
    name: 'fibre-optic cable', short: 'Fibre optic', ports: ['sc'],
    what: 'Pulses of light in a thin glass core. The fastest, over kilometres, untouched by electrical interference and hard to tap; dearer, and harder to fit and join.',
  },
  wifi: {
    name: 'Wi-Fi', short: 'Wi-Fi', ports: ['wifi'],
    what: 'Radio between a device and an access point: no cable, so devices can move about. Slower than a cable, tens of metres indoors, and easier to listen in on, so it is protected by a password and encryption (WPA2).',
  },
};

export const portName: Record<Port, string> = {
  rj45: 'RJ-45 socket', bnc: 'BNC T-connector', f: 'F connector (coaxial line)', sc: 'fibre socket (SC)', wifi: 'Wi-Fi',
};

export const emptyNet = (areas?: readonly Area[], apart?: number): Net => ({ devices: [], links: [], next: 1, sent: [], ...(areas ? { areas } : {}), ...(apart ? { apart } : {}) });

// The area a device stands in, or undefined.
export const areaOf = (net: Net, d: Device): Area | undefined => net.areas?.find((r) => d.x >= r.x && d.x <= r.x + r.w && d.y >= r.y && d.y <= r.y + r.h);

export const deviceOf = (net: Net, id: string): Device | undefined => net.devices.find((d) => d.id === id);
export const byName = (net: Net, name: string): Device | undefined => net.devices.find((d) => d.name === name);
export const linkOf = (net: Net, id: string): Link | undefined => net.links.find((l) => l.id === id);
export const linksOf = (net: Net, id: string): Link[] => net.links.filter((l) => l.a === id || l.b === id);
export const other = (l: Link, id: string): string => (l.a === id ? l.b : l.a);
export const between = (net: Net, a: string, b: string): Link | undefined => net.links.find((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a));
export const isHost = (d: Device): boolean => Boolean(kinds[d.kind].host);
export const hosts = (net: Net): Device[] => net.devices.filter(isHost);

// A device as the subject or object of a sentence: "Computer 2", "the switch".
export function the(d: Device): string {
  return kinds[d.kind].numbered || /\d$/.test(d.name) ? d.name : `the ${d.name.toLowerCase()}`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function linkName(net: Net, l: Link): string {
  return `${cap(media[l.medium].name)} between ${deviceOf(net, l.a)?.name} and ${deviceOf(net, l.b)?.name}`;
}

// A change to what is joined (not a move) makes earlier packets history.
const changed = (net: Net, patch: Partial<Net>): Net => ({ ...net, ...patch, sent: [] });

const clampX = (x: number) => Math.round(Math.min(W - 40, Math.max(40, x)));
const clampY = (y: number) => Math.round(Math.min(H - 44, Math.max(34, y)));

// The name a new device of this kind takes: Computer 1, 2, …; Switch, then
// Switch 2. The lowest number not in use, so a removed one's name returns.
function nameFor(net: Net, kind: DeviceKind): string {
  const k = kinds[kind];
  const taken = new Set(net.devices.map((d) => d.name));
  if (!k.numbered && !taken.has(k.name)) return k.name;
  for (let n = k.numbered ? 1 : 2; ; n++) if (!taken.has(`${k.name} ${n}`)) return `${k.name} ${n}`;
}

export function addDevice(net: Net, kind: DeviceKind, x: number, y: number): Net | string {
  if (net.devices.length >= MAX_DEVICES) return `The desk takes ${MAX_DEVICES} devices. Remove one first.`;
  if (kind === 'internet' && net.devices.some((d) => d.kind === 'internet')) return 'There is one internet. Join more lines to the one on the desk.';
  const d: Device = { id: `d${net.next}`, kind, name: nameFor(net, kind), x: clampX(x), y: clampY(y) };
  return changed(net, { devices: [...net.devices, d], next: net.next + 1 });
}

// Where a device goes when it is placed without a point (by keyboard): the
// first spot on a grid not near another device.
export function freeSpot(net: Net): { x: number; y: number } {
  for (let y = 60; y <= H - 60; y += 90) {
    for (let x = 60; x <= W - 60; x += 96) {
      if (net.devices.every((d) => Math.hypot(d.x - x, d.y - y) > 70)) return { x, y };
    }
  }
  return { x: W / 2, y: H / 2 };
}

export function moveDevice(net: Net, id: string, x: number, y: number): Net {
  return { ...net, devices: net.devices.map((d) => (d.id === id ? { ...d, x: clampX(x), y: clampY(y) } : d)) };
}

export function removeDevice(net: Net, id: string): Net {
  return changed(net, { devices: net.devices.filter((d) => d.id !== id), links: net.links.filter((l) => l.a !== id && l.b !== id) });
}

export function power(net: Net, id: string): Net {
  return changed(net, { devices: net.devices.map((d) => (d.id === id ? { ...d, off: !d.off } : d)) });
}

// Sockets of a kind on a device not yet used. A terminator takes one side
// of a computer's T-connector.
export function freePorts(net: Net, d: Device, port: Port): number {
  const used = linksOf(net, d.id).filter((l) => l.port === port).length + (port === 'bnc' && d.terminator ? 1 : 0);
  return (kinds[d.kind].ports[port] ?? 0) - used;
}

const coaxOf = (net: Net, id: string) => linksOf(net, id).filter((l) => l.port === 'bnc');

// The computers on one coaxial bus with `id`, and its cables.
export function busOf(net: Net, id: string): { members: string[]; links: Link[] } {
  const members = [id];
  const links: Link[] = [];
  for (let i = 0; i < members.length; i++) {
    for (const l of coaxOf(net, members[i] as string)) {
      if (!links.includes(l)) links.push(l);
      const o = other(l, members[i] as string);
      if (!members.includes(o)) members.push(o);
    }
  }
  return { members, links };
}

// Why one end cannot take this link, or null when it can.
function noSocket(d: Device, medium: Medium): string {
  const subject = cap(the(d));
  if (medium === 'wifi') {
    if (d.kind === 'pc') return `${subject} has no Wi-Fi: a desktop computer here joins by cable.`;
    return `${subject} has no Wi-Fi: it has ${kinds[d.kind].has}.`;
  }
  let hint = '';
  if (medium === 'coax' && kinds[d.kind].relay) hint = ' Coaxial cable makes a bus from computer to computer, or brings the provider\'s line to a modem.';
  if (medium === 'fibre' && (d.kind === 'pc' || d.kind === 'laptop' || d.kind === 'printer')) hint = ' Fibre is used between switches, routers and servers, and for long runs between buildings.';
  if (medium === 'utp' && d.kind === 'internet') hint = ' A network reaches the internet through a modem on the provider\'s line.';
  return `${subject} has no socket for ${media[medium].name}: it has ${kinds[d.kind].has}.${hint}`;
}

// Join two devices with a link of a medium: refused, with the reason, when
// it does not fit.
export function join(net: Net, aId: string, bId: string, medium: Medium): Net | string {
  const a = deviceOf(net, aId);
  const b = deviceOf(net, bId);
  if (!a || !b) return 'Choose two devices on the desk.';
  if (a.id === b.id) return 'A link joins two different devices.';
  if (between(net, a.id, b.id)) return `${cap(the(a))} and ${the(b)} are already joined.`;
  if (medium === 'wifi') {
    for (const d of [a, b]) if (!kinds[d.kind].ports.wifi) return noSocket(d, medium);
    if (a.kind === 'wap' && b.kind === 'wap') return 'Two access points are not joined to each other here: join each to the switch by cable.';
    if (a.kind !== 'wap' && b.kind !== 'wap') return `Wi-Fi joins a device to a wireless access point. ${cap(the(a))} and ${the(b)} both need one between them.`;
  }
  for (const d of [a, b]) if (!media[medium].ports.some((p) => kinds[d.kind].ports[p])) return noSocket(d, medium);
  const [ra, rb] = [areaOf(net, a), areaOf(net, b)];
  if (net.apart && ra && rb && ra !== rb && medium !== 'fibre') {
    return medium === 'wifi'
      ? `${ra.label} and ${rb.label} are ${net.apart} m apart, far beyond Wi-Fi's few tens of metres. Join them with fibre-optic cable.`
      : `${ra.label} and ${rb.label} are ${net.apart} m apart. Copper cable carries a signal only about 100 m (twisted pair) to 185 m (thin coaxial): join them with fibre-optic cable.`;
  }
  const port = media[medium].ports.find((p) => kinds[a.kind].ports[p] && kinds[b.kind].ports[p]);
  if (!port) {
    return 'A computer\'s BNC T-connector and the provider\'s line (an F connector) do not mate: BNC joins computers in a bus; the modem\'s coaxial socket takes the provider\'s line.';
  }
  for (const d of [a, b]) {
    if (freePorts(net, d, port) > 0) continue;
    if (port === 'bnc') {
      return d.terminator
        ? `${cap(the(d))} has a terminator on the free side of its T-connector. Take it off to carry the bus on.`
        : `Both sides of ${the(d)}'s T-connector already carry the bus: it is in the middle of it.`;
    }
    const n = kinds[d.kind].ports[port] ?? 0;
    return port === 'wifi'
      ? `${cap(the(d))} already has ${n} devices on its Wi-Fi.`
      : `${cap(the(d))} has no free ${portName[port]}: ${n === 1 ? 'its one is' : `all ${n} are`} in use.`;
  }
  if (port === 'bnc' && busOf(net, a.id).members.includes(b.id)) {
    return 'That would close the coaxial cable into a loop. A bus is one cable with two ends, each closed by a terminator.';
  }
  const link: Link = { id: `l${net.next}`, medium, port, a: a.id, b: b.id };
  return changed(net, { links: [...net.links, link], next: net.next + 1 });
}

export function removeLink(net: Net, id: string): Net {
  return changed(net, { links: net.links.filter((l) => l.id !== id) });
}

export function cutLink(net: Net, id: string): Net {
  return changed(net, { links: net.links.map((l) => (l.id === id ? { ...l, cut: true } : l)) });
}

// A new cable of the same kind in the same sockets: mends a cut or a fault.
export function renewLink(net: Net, id: string): Net {
  return changed(net, { links: net.links.map((l) => (l.id === id ? { id: l.id, medium: l.medium, port: l.port, a: l.a, b: l.b, renewed: true } : l)) });
}

export function fitTerminator(net: Net, id: string): Net | string {
  const d = deviceOf(net, id);
  if (!d) return 'Choose a computer.';
  if (!kinds[d.kind].ports.bnc) return `A terminator closes the end of a coaxial bus, on a computer's T-connector. ${cap(the(d))} has none.`;
  if (d.terminator) return `${cap(the(d))} already has a terminator.`;
  const n = coaxOf(net, id).length;
  if (n === 0) return `${cap(the(d))} is not on a bus yet: join it to the next computer with coaxial cable first.`;
  if (n === 2) return `${cap(the(d))} is in the middle of the bus: both sides of its T-connector carry the cable. Terminators go at the two ends.`;
  return changed(net, { devices: net.devices.map((x) => (x.id === id ? { ...x, terminator: true } : x)) });
}

export function takeOffTerminator(net: Net, id: string): Net {
  return changed(net, { devices: net.devices.map((x) => (x.id === id ? { ...x, terminator: false } : x)) });
}

// ---- Topology -------------------------------------------------------------

export type ShapeKind = 'point' | 'star' | 'bus' | 'ring' | 'mesh' | 'partial-mesh' | 'tree' | 'hybrid' | 'other';

export interface Shape {
  kind: ShapeKind;
  // Every device in this part of the network.
  members: string[];
  // A star's centre; a tree's centres.
  centres?: string[];
  // A bus's two ends, and whether each has its terminator.
  ends?: string[];
  terminated?: boolean;
  // A ring's devices in the order a packet goes round; a mesh's core.
  order?: string[];
}

// The modem and the internet are the way out of a network, not part of
// its layout, so a star whose router goes on to a modem is still a star.
const inLayout = (d: Device) => d.kind !== 'modem' && d.kind !== 'internet';

// The 2-core: what is left when devices joined by one link are taken off,
// again and again. A ring with branches leaves the ring.
function core(nodes: string[], adj: Map<string, string[]>): Set<string> {
  const left = new Set(nodes);
  let more = true;
  while (more) {
    more = false;
    for (const n of [...left]) {
      if ((adj.get(n) ?? []).filter((m) => left.has(m)).length < 2) { left.delete(n); more = true; }
    }
  }
  return left;
}

// The ring's devices in order, starting from the earliest placed.
function cycleOrder(set: Set<string>, adj: Map<string, string[]>, order: (id: string) => number): string[] {
  const start = [...set].sort((p, q) => order(p) - order(q))[0] as string;
  const out = [start];
  const nexts = (adj.get(start) ?? []).filter((m) => set.has(m)).sort((p, q) => order(p) - order(q));
  let prev = start;
  let at = nexts[0] as string;
  while (at !== start && out.length <= set.size) {
    out.push(at);
    const step = (adj.get(at) ?? []).find((m) => set.has(m) && m !== prev) as string;
    prev = at;
    at = step;
  }
  return out;
}

// Each separate network on the desk, and its topology, read from how the
// devices are joined (cut and faulty cables count: they are still laid).
export function shapes(net: Net): Shape[] {
  const place = (id: string) => net.devices.findIndex((d) => d.id === id);
  const ids = net.devices.filter(inLayout).map((d) => d.id);
  const inSet = new Set(ids);
  const links = net.links.filter((l) => inSet.has(l.a) && inSet.has(l.b));
  const adj = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const l of links) { adj.get(l.a)?.push(l.b); adj.get(l.b)?.push(l.a); }
  const seen = new Set<string>();
  const out: Shape[] = [];
  for (const id of ids) {
    if (seen.has(id)) continue;
    const members = [id];
    seen.add(id);
    for (let i = 0; i < members.length; i++) {
      for (const m of adj.get(members[i] as string) ?? []) if (!seen.has(m)) { seen.add(m); members.push(m); }
    }
    if (members.length < 2) continue;
    const mine = new Set(members);
    const edges = links.filter((l) => mine.has(l.a));
    const deg = (n: string) => (adj.get(n) ?? []).length;
    const dev = (n: string) => deviceOf(net, n) as Device;
    if (edges.length === members.length - 1) {
      if (members.length === 2) { out.push({ kind: 'point', members }); continue; }
      const coax = edges.filter((l) => l.port === 'bnc').length;
      if (coax === edges.length) {
        const ends = members.filter((n) => deg(n) === 1);
        out.push({ kind: 'bus', members, ends, terminated: ends.every((n) => dev(n).terminator) });
        continue;
      }
      if (coax > 0) { out.push({ kind: 'hybrid', members }); continue; }
      const inner = members.filter((n) => deg(n) >= 2);
      if (inner.length === 1 && kinds[dev(inner[0] as string).kind].relay) out.push({ kind: 'star', members, centres: inner });
      else if (inner.every((n) => kinds[dev(n).kind].relay)) out.push({ kind: 'tree', members, centres: inner });
      else out.push({ kind: 'other', members });
      continue;
    }
    const c = core(members, adj);
    const coreEdges = edges.filter((l) => c.has(l.a) && c.has(l.b));
    const simple = c.size >= 3 && [...c].every((n) => (adj.get(n) ?? []).filter((m) => c.has(m)).length === 2);
    if (simple && coreEdges.every((l) => l.medium !== 'wifi')) out.push({ kind: 'ring', members, order: cycleOrder(c, adj, place) });
    else if (c.size >= 4 && coreEdges.length === (c.size * (c.size - 1)) / 2) out.push({ kind: 'mesh', members, order: [...c] });
    else out.push({ kind: 'partial-mesh', members, order: [...c] });
  }
  return out;
}

export const shapeOf = (net: Net, id: string): Shape | undefined => shapes(net).find((s) => s.members.includes(id));

const names = (net: Net, ids: readonly string[]) => {
  const n = ids.map((id) => deviceOf(net, id)?.name ?? id);
  return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
};

export function describeShape(net: Net, s: Shape): string {
  switch (s.kind) {
    case 'point': return `Two devices joined directly: ${names(net, s.members)}.`;
    case 'star': return `Star, around ${the(deviceOf(net, s.centres?.[0] as string) as Device)}.`;
    case 'bus': {
      const missing = (s.ends ?? []).filter((id) => !deviceOf(net, id)?.terminator);
      return `Bus of ${s.members.length} computers${missing.length === 0 ? ', with a terminator at each end.' : `: no terminator at ${names(net, missing)}.`}`;
    }
    case 'ring': return `Ring: ${names(net, s.order ?? [])}${s.order && s.order.length < s.members.length ? ', with devices hanging off it' : ''}.`;
    case 'mesh': return `Mesh: each of ${names(net, s.order ?? [])} joined to every other.`;
    case 'partial-mesh': return 'Partial mesh: some devices have more than one path between them.';
    case 'tree': return `Tree: stars around ${names(net, s.centres ?? [])}, joined together.`;
    case 'hybrid': return 'Hybrid: a coaxial bus joined to other cabling.';
    case 'other': return 'Not one of the topologies: a computer is in the middle, and a computer does not pass on packets meant for others.';
  }
}

// ---- Packets --------------------------------------------------------------

export interface Trip {
  from: string;
  to: string;
  reached: boolean;
  // The devices the packet passes, in order (a bus passes every computer
  // on the cable between sender and receiver), and the links it uses.
  path: string[];
  links: string[];
  // Links a copy also went down: out of a hub's other ports, along a bus.
  floods: string[];
  // Where it stopped: the last device it reached, and the link or device at
  // fault, when it is one.
  stop?: { at: string; link?: string; device?: string };
  says: string;
}

interface Edge { to: string; links: string[]; via: string[]; ring?: boolean; bus?: boolean }

interface Ring { order: string[]; links: Set<string>; fault?: { link?: string; device?: string } }

// A ring's working: any cable cut or faulty, or any device on it off,
// stops the whole ring. Returns the first fault met going round.
function rings(net: Net): Ring[] {
  return shapes(net).filter((s) => s.kind === 'ring').map((s) => {
    const order = s.order as string[];
    const links = new Set<string>();
    let fault: Ring['fault'];
    order.forEach((id, i) => {
      const next = order[(i + 1) % order.length] as string;
      const l = between(net, id, next) as Link;
      links.add(l.id);
      if (!fault && deviceOf(net, id)?.off) fault = { device: id };
      if (!fault && (l.cut || l.broken)) fault = { link: l.id };
    });
    return { order, links, fault };
  });
}

// Why a bus is down, or null when it works.
function busFault(net: Net, bus: { members: string[]; links: Link[] }): { why: string; link?: string; device?: string } | null {
  for (const l of bus.links) {
    if (l.cut) return { why: `the bus cable is cut between ${deviceOf(net, l.a)?.name} and ${deviceOf(net, l.b)?.name}`, link: l.id };
    if (l.broken) return { why: `the bus cable is broken between ${deviceOf(net, l.a)?.name} and ${deviceOf(net, l.b)?.name}`, link: l.id };
  }
  const ends = bus.members.filter((id) => coaxOf(net, id).length === 1);
  const open = ends.find((id) => !deviceOf(net, id)?.terminator);
  if (open) return { why: `there is no terminator at ${the(deviceOf(net, open) as Device)}'s end`, device: open };
  return null;
}

// The cables along a bus from one computer to another, and the computers
// passed on the way.
function alongBus(net: Net, from: string, to: string): { links: string[]; via: string[] } {
  const back = new Map<string, Link>([[from, undefined as unknown as Link]]);
  const queue = [from];
  while (queue.length) {
    const at = queue.shift() as string;
    for (const l of coaxOf(net, at)) {
      const o = other(l, at);
      if (!back.has(o)) { back.set(o, l); queue.push(o); }
    }
  }
  const links: string[] = [];
  const via: string[] = [];
  for (let at = to; at !== from;) {
    const l = back.get(at) as Link;
    links.unshift(l.id);
    at = other(l, at);
    if (at !== from) via.unshift(at);
  }
  return { links, via };
}

// A modem gives one connection: the device on its RJ-45 socket must be a
// router or a single device, not a switch, hub or access point.
const modemBlocked = (net: Net, l: Link) => {
  if (l.port !== 'rj45') return false;
  const a = deviceOf(net, l.a) as Device;
  const b = deviceOf(net, l.b) as Device;
  const sharer = (d: Device) => d.kind === 'hub' || d.kind === 'switch' || d.kind === 'wap';
  return (a.kind === 'modem' && sharer(b)) || (b.kind === 'modem' && sharer(a));
};

// Who can pass a packet to whom. `ideal` is the network as laid, faults
// and all (where a packet would go if nothing were wrong); otherwise only
// what works. `loose` lets every device pass packets on and ignores the
// modem's one connection, to say why a laid path is no path.
function edgesOf(net: Net, mode: 'works' | 'ideal' | 'loose'): Map<string, Edge[]> {
  const ideal = mode !== 'works';
  const out = new Map<string, Edge[]>(net.devices.map((d) => [d.id, []]));
  const add = (from: string, e: Edge) => out.get(from)?.push(e);
  const ringOf = new Map<string, Ring>();
  for (const r of rings(net)) for (const l of r.links) ringOf.set(l, r);
  for (const l of net.links) {
    if (l.port === 'bnc') continue;
    const r = ringOf.get(l.id);
    if (r && mode !== 'loose') {
      if (!ideal && r.fault) continue;
      const i = r.order.indexOf(l.a);
      const forward = r.order[(i + 1) % r.order.length] === l.b;
      const [p, q] = forward ? [l.a, l.b] : [l.b, l.a];
      add(p, { to: q, links: [l.id], via: [], ring: true });
      continue;
    }
    if (!ideal && (l.cut || l.broken)) continue;
    if (mode !== 'loose' && modemBlocked(net, l)) continue;
    add(l.a, { to: l.b, links: [l.id], via: [] });
    add(l.b, { to: l.a, links: [l.id], via: [] });
  }
  const done = new Set<string>();
  for (const d of net.devices) {
    if (done.has(d.id) || coaxOf(net, d.id).length === 0) continue;
    const bus = busOf(net, d.id);
    bus.members.forEach((m) => done.add(m));
    if (!ideal && busFault(net, bus)) continue;
    // A bus is one shared cable: every computer on it reaches every other
    // directly, past any that are switched off.
    for (const p of bus.members) for (const q of bus.members) if (p !== q) add(p, { to: q, ...alongBus(net, p, q), bus: true });
  }
  return out;
}

interface Step { edge: Edge; from: string }

// The shortest way from one device to another, or null. A device in the
// middle must pass packets on: a relay always, a computer only round a
// ring. In `works`, a device that is off cannot be passed or reached.
function route(net: Net, from: string, to: string, mode: 'works' | 'ideal' | 'loose'): Step[] | null {
  const edges = edgesOf(net, mode);
  const key = (id: string, ring: boolean) => `${id}|${ring ? 1 : 0}`;
  const back = new Map<string, { prev: string; step: Step } | null>([[key(from, false), null]]);
  const queue: [string, boolean][] = [[from, false]];
  while (queue.length) {
    const [at, viaRing] = queue.shift() as [string, boolean];
    const d = deviceOf(net, at) as Device;
    for (const e of edges.get(at) ?? []) {
      const middle = at !== from;
      if (middle && mode !== 'loose' && !kinds[d.kind].relay && !(viaRing && e.ring)) continue;
      const next = deviceOf(net, e.to) as Device;
      if (mode === 'works' && next.off) continue;
      const k = key(e.to, Boolean(e.ring));
      if (back.has(k)) continue;
      back.set(k, { prev: key(at, viaRing), step: { edge: e, from: at } });
      if (e.to === to) {
        const steps: Step[] = [];
        for (let c: string | undefined = k; c && back.get(c);) {
          const b = back.get(c) as { prev: string; step: Step };
          steps.unshift(b.step);
          c = b.prev;
        }
        return steps;
      }
      queue.push([e.to, Boolean(e.ring)]);
    }
  }
  return null;
}

const pathOf = (from: string, steps: Step[]) => [from, ...steps.flatMap((s) => [...s.edge.via, s.edge.to])];

// The words for a packet delivered: the way it went, and what each kind of
// device on the way did with it.
function deliveredSays(net: Net, path: string[], steps: Step[], copied: string[]): string {
  const ds = path.map((id) => deviceOf(net, id) as Device);
  const parts = [`Delivered: ${ds.map((d) => d.name).join(' → ')}.`];
  const middle = new Set(steps.slice(0, -1).map((s) => s.edge.to));
  const kindsOnWay = new Set([...middle].map((id) => deviceOf(net, id)?.kind));
  if (kindsOnWay.has('hub')) parts.push(copied.length ? `The hub repeated it out of every port: ${names(net, copied)} also got a copy and threw it away.` : 'The hub repeated it out of every port.');
  if (kindsOnWay.has('switch')) parts.push('The switch sent it out of one port only, the addressed device\'s.');
  if (steps.some((s) => s.edge.bus)) parts.push('Every computer on the bus saw it pass; only the one it was addressed to kept it.');
  if (steps.some((s) => s.edge.ring)) parts.push('It went one way round the ring, each computer passing it on.');
  if (kindsOnWay.has('router')) parts.push('The router passed it from one network to the other.');
  return parts.join(' ');
}

// Send a packet from one device to another: where it goes, and why it stops
// when it does not arrive. Nothing is changed; see sendPacket.
export function send(net: Net, fromId: string, toId: string): Trip {
  const from = deviceOf(net, fromId);
  const to = deviceOf(net, toId);
  const empty = { from: fromId, to: toId, path: [fromId], links: [], floods: [] };
  if (!from || !to || from.id === to.id) return { ...empty, reached: false, says: 'Choose two different devices.' };
  if (from.off) return { ...empty, reached: false, stop: { at: from.id, device: from.id }, says: `${cap(the(from))} is switched off.` };

  const works = route(net, from.id, to.id, 'works');
  if (works) {
    const path = pathOf(from.id, works);
    const used = new Set(works.flatMap((s) => s.edge.links));
    const floods = new Set<string>();
    const copied = new Set<string>();
    for (const s of works.slice(1)) {
      const hub = deviceOf(net, s.from) as Device;
      if (hub.kind !== 'hub') continue;
      for (const l of linksOf(net, hub.id)) {
        if (used.has(l.id) || l.cut || l.broken) continue;
        floods.add(l.id);
        if (!deviceOf(net, other(l, hub.id))?.off) copied.add(other(l, hub.id));
      }
    }
    for (const s of works) {
      if (!s.edge.bus) continue;
      for (const l of busOf(net, s.from).links) if (!used.has(l.id)) floods.add(l.id);
    }
    return { from: from.id, to: to.id, reached: true, path, links: [...used], floods: [...floods], says: deliveredSays(net, path, works, [...copied]) };
  }

  // Not delivered: walk the way it would have gone and stop at the fault.
  const laid = route(net, from.id, to.id, 'ideal');
  if (!laid) {
    const loose = route(net, from.id, to.id, 'loose');
    if (!loose) return { ...empty, reached: false, stop: { at: from.id }, says: `Not delivered: ${the(from)} and ${the(to)} are not joined, by cable or Wi-Fi, directly or through a switch, hub or router.` };
    const blockedModem = loose.find((s) => s.edge.links.some((id) => modemBlocked(net, linkOf(net, id) as Link)));
    if (blockedModem) {
      return { ...empty, reached: false, stop: { at: from.id }, says: 'Not delivered: a modem gives one connection, for one device. To share the internet among a network, put a router between the modem and the switch.' };
    }
    const host = loose.slice(0, -1).map((s) => deviceOf(net, s.edge.to) as Device).find((d) => !kinds[d.kind].relay);
    return { ...empty, reached: false, stop: { at: from.id }, says: `Not delivered: the way goes through ${the(host as Device)}, and a ${(host as Device).kind === 'pc' ? 'computer' : (host as Device).name.toLowerCase()} does not pass on packets meant for others. Join them through a switch or a hub.` };
  }
  const path: string[] = [from.id];
  const links: string[] = [];
  const ringList = rings(net);
  for (const s of laid) {
    const stopHere = (says: string, fault: { link?: string; device?: string }): Trip =>
      ({ from: from.id, to: to.id, reached: false, path, links, floods: [], stop: { at: s.from, ...fault }, says: `Not delivered: ${says}` });
    if (s.edge.ring) {
      const r = ringList.find((x) => x.links.has(s.edge.links[0] as string)) as Ring;
      if (r.fault) {
        const where = r.fault.link ? (() => { const l = linkOf(net, r.fault.link) as Link; return `the cable between ${deviceOf(net, l.a)?.name} and ${deviceOf(net, l.b)?.name} is ${l.cut ? 'cut' : 'faulty: it carries nothing'}`; })() : `${the(deviceOf(net, r.fault.device as string) as Device)} is switched off`;
        return stopHere(`${where}. Everything on a ring goes all the way round, so one break stops the whole ring.`, r.fault);
      }
    } else if (s.edge.bus) {
      const fault = busFault(net, busOf(net, s.from));
      if (fault) return stopHere(`the bus is down: ${fault.why}. An open end reflects the signal back along the cable and garbles every packet, on both sides.`, fault);
    } else {
      const l = linkOf(net, s.edge.links[0] as string) as Link;
      const there = deviceOf(net, s.edge.to) as Device;
      if (l.cut) return stopHere(`the cable between ${deviceOf(net, s.from)?.name} and ${there.name} is cut.`, { link: l.id });
      if (l.broken) return stopHere(`it left ${the(deviceOf(net, s.from) as Device)} and went no further: the cable to ${the(there)} carries nothing. It is faulty.`, { link: l.id });
    }
    const there = deviceOf(net, s.edge.to) as Device;
    if (there.off) return stopHere(`${the(there)} is switched off.`, { device: there.id });
    path.push(...s.edge.via, s.edge.to);
    links.push(...s.edge.links);
  }
  return { from: from.id, to: to.id, reached: false, path, links, floods: [], stop: { at: from.id }, says: 'Not delivered.' };
}

// Send a packet and keep the record of it (see Sent).
export function sendPacket(net: Net, from: string, to: string): { net: Net; trip: Trip } {
  const trip = send(net, from, to);
  if (!deviceOf(net, from) || !deviceOf(net, to) || from === to) return { net, trip };
  return { net: { ...net, sent: [...net.sent, { from, to, reached: trip.reached }] }, trip };
}

export const reaches = (net: Net, from: string, to: string): boolean => send(net, from, to).reached;
