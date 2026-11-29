// Ported from web/src/complabs/networks/net.test.ts (the same cases against the app's copy of the logic).
import {
  addDevice, between, busOf, byName, cutLink, describeShape, emptyNet, fitTerminator, join, moveDevice, power, removeDevice, removeLink, renewLink, send, sendPacket, shapes, takeOffTerminator,
  type DeviceKind, type Medium, type Net,
} from '@/features/labs/computer/networks/net';

const ok = (r: Net | string): Net => { if (typeof r === 'string') throw new Error(r); return r; };
const id = (net: Net, name: string) => (byName(net, name) as { id: string }).id;
// Put devices on the desk, then join them by name.
function desk(kinds: DeviceKind[], wires: [string, string, Medium][] = []): Net {
  let net = emptyNet();
  kinds.forEach((k, i) => { net = ok(addDevice(net, k, 60 + (i % 6) * 90, 60 + Math.floor(i / 6) * 120)); });
  for (const [a, b, m] of wires) net = ok(join(net, id(net, a), id(net, b), m));
  return net;
}
const refusal = (net: Net, a: string, b: string, m: Medium) => join(net, id(net, a), id(net, b), m) as string;
const trip = (net: Net, a: string, b: string) => send(net, id(net, a), id(net, b));
const link = (net: Net, a: string, b: string) => (between(net, id(net, a), id(net, b)) as { id: string }).id;
const star = (centre: DeviceKind, n: number) => desk([centre, ...Array<DeviceKind>(n).fill('pc')], Array.from({ length: n }, (_, i) => [`Computer ${i + 1}`, centre === 'switch' ? 'Switch' : 'Hub', 'utp'] as [string, string, Medium]));
const bus = (n: number) => {
  let net = desk(Array<DeviceKind>(n).fill('pc'), Array.from({ length: n - 1 }, (_, i) => [`Computer ${i + 1}`, `Computer ${i + 2}`, 'coax'] as [string, string, Medium]));
  net = ok(fitTerminator(net, id(net, 'Computer 1')));
  return ok(fitTerminator(net, id(net, `Computer ${n}`)));
};

describe('devices', () => {
  it('names computers from 1 and other kinds from their second, and reuses a freed name', () => {
    let net = desk(['pc', 'pc', 'switch', 'switch']);
    expect(net.devices.map((d) => d.name)).toEqual(['Computer 1', 'Computer 2', 'Switch', 'Switch 2']);
    net = removeDevice(net, id(net, 'Computer 1'));
    net = ok(addDevice(net, 'pc', 0, 0));
    expect(net.devices.map((d) => d.name)).toContain('Computer 1');
  });

  it('keeps devices on the desk, and takes their cables with them when removed', () => {
    let net = desk(['pc', 'switch'], [['Computer 1', 'Switch', 'utp']]);
    net = moveDevice(net, id(net, 'Computer 1'), -500, 9000);
    expect(byName(net, 'Computer 1')).toMatchObject({ x: 40, y: 376 });
    expect(removeDevice(net, id(net, 'Switch')).links).toEqual([]);
  });

  it('has one internet and a full desk', () => {
    expect(addDevice(desk(['internet']), 'internet', 0, 0)).toMatch(/one internet/);
    expect(addDevice(desk(Array<DeviceKind>(16).fill('pc')), 'pc', 0, 0)).toMatch(/16 devices/);
  });
});

describe('what fits where', () => {
  it('refuses a cable the socket is not made for, with the reason', () => {
    const net = desk(['pc', 'switch', 'phone', 'internet', 'hub', 'laptop', 'wap', 'modem']);
    expect(refusal(net, 'Computer 1', 'Switch', 'fibre')).toBe('Computer 1 has no socket for fibre-optic cable: it has two RJ-45 sockets and a BNC T-connector. Fibre is used between switches, routers and servers, and for long runs between buildings.');
    expect(refusal(net, 'Phone', 'Switch', 'utp')).toMatch(/^The phone has no socket for twisted-pair cable \(UTP\): it has Wi-Fi only\.$/);
    expect(refusal(net, 'Switch', 'Internet', 'utp')).toMatch(/A network reaches the internet through a modem/);
    expect(refusal(net, 'Hub', 'Computer 1', 'coax')).toMatch(/Coaxial cable makes a bus from computer to computer/);
    expect(refusal(net, 'Computer 1', 'Modem', 'coax')).toMatch(/BNC T-connector and the provider's line \(an F connector\) do not mate/);
  });

  it('joins by Wi-Fi only a device with Wi-Fi to an access point', () => {
    const net = desk(['pc', 'phone', 'laptop', 'wap', 'wap']);
    expect(refusal(net, 'Computer 1', 'Access point', 'wifi')).toMatch(/Computer 1 has no Wi-Fi: a desktop computer here joins by cable/);
    expect(refusal(net, 'Phone', 'Laptop', 'wifi')).toMatch(/Wi-Fi joins a device to a wireless access point/);
    expect(refusal(net, 'Access point', 'Access point 2', 'wifi')).toMatch(/Two access points/);
    expect(typeof join(net, id(net, 'Phone'), id(net, 'Access point'), 'wifi')).not.toBe('string');
  });

  it('refuses a second cable between the same two, and one to itself', () => {
    const net = desk(['pc', 'switch'], [['Computer 1', 'Switch', 'utp']]);
    expect(refusal(net, 'Switch', 'Computer 1', 'utp')).toBe('The switch and Computer 1 are already joined.');
    expect(refusal(net, 'Switch', 'Switch', 'utp')).toMatch(/two different devices/);
  });

  it('counts sockets: a laptop has one RJ-45, a computer two', () => {
    const net = desk(['laptop', 'switch', 'hub', 'pc'], [['Laptop', 'Switch', 'utp'], ['Computer 1', 'Switch', 'utp'], ['Computer 1', 'Hub', 'utp']]);
    expect(refusal(net, 'Laptop', 'Hub', 'utp')).toBe('The laptop has no free RJ-45 socket: its one is in use.');
    expect(refusal(net, 'Computer 1', 'Laptop', 'utp')).toMatch(/Computer 1 has no free RJ-45 socket: all 2 are in use/);
  });

  it('keeps a bus one cable with two ends, closed by terminators', () => {
    let net = desk(['pc', 'pc', 'pc'], [['Computer 1', 'Computer 2', 'coax'], ['Computer 2', 'Computer 3', 'coax']]);
    expect(refusal(net, 'Computer 3', 'Computer 1', 'coax')).toMatch(/close the coaxial cable into a loop/);
    expect(fitTerminator(net, id(net, 'Computer 2'))).toMatch(/in the middle of the bus/);
    net = ok(fitTerminator(net, id(net, 'Computer 3')));
    expect(fitTerminator(net, id(net, 'Computer 3'))).toMatch(/already has a terminator/);
    const four = ok(addDevice(net, 'pc', 0, 0));
    expect(refusal(four, 'Computer 3', 'Computer 4', 'coax')).toMatch(/has a terminator on the free side of its T-connector/);
    expect(fitTerminator(four, id(four, 'Computer 4'))).toMatch(/not on a bus yet/);
    expect(refusal(net, 'Computer 2', 'Computer 3', 'coax')).toMatch(/already joined/);
    expect(busOf(net, id(net, 'Computer 1')).members).toHaveLength(3);
    expect(takeOffTerminator(net, id(net, 'Computer 3')).devices.every((d) => !d.terminator)).toBe(true);
  });

  it('refuses copper between blocks far apart', () => {
    let net = emptyNet([{ label: 'Block A', x: 0, y: 0, w: 280, h: 420 }, { label: 'Block B', x: 300, y: 0, w: 300, h: 420 }], 300);
    net = ok(addDevice(net, 'switch', 100, 100));
    net = ok(addDevice(net, 'switch', 400, 100));
    expect(refusal(net, 'Switch', 'Switch 2', 'utp')).toMatch(/^Block A and Block B are 300 m apart\. Copper cable/);
    expect(typeof join(net, id(net, 'Switch'), id(net, 'Switch 2'), 'fibre')).not.toBe('string');
  });
});

describe('topology', () => {
  const words = (net: Net) => shapes(net).map((s) => describeShape(net, s));

  it('reads a star, with its router still a star', () => {
    expect(words(star('switch', 3))).toEqual(['Star, around the switch.']);
    const online = desk(['switch', 'pc', 'pc', 'router', 'modem', 'internet'], [['Computer 1', 'Switch', 'utp'], ['Computer 2', 'Switch', 'utp'], ['Router', 'Switch', 'utp'], ['Router', 'Modem', 'utp'], ['Modem', 'Internet', 'fibre']]);
    expect(shapes(online).map((s) => s.kind)).toEqual(['star']);
  });

  it('reads a bus and says where a terminator is missing', () => {
    const b = bus(4);
    expect(words(b)).toEqual(['Bus of 4 computers, with a terminator at each end.']);
    expect(words(takeOffTerminator(b, id(b, 'Computer 4')))).toEqual(['Bus of 4 computers: no terminator at Computer 4.']);
  });

  it('reads a ring, a full mesh, a partial mesh, a tree, a hybrid, and a chain that is none', () => {
    const ring = desk(['pc', 'pc', 'pc', 'pc'], [['Computer 1', 'Computer 2', 'utp'], ['Computer 2', 'Computer 3', 'utp'], ['Computer 3', 'Computer 4', 'utp'], ['Computer 4', 'Computer 1', 'utp']]);
    expect(words(ring)).toEqual(['Ring: Computer 1, Computer 2, Computer 3 and Computer 4.']);
    const r = ['Router', 'Router 2', 'Router 3', 'Router 4'];
    const pairs = r.flatMap((a, i) => r.slice(i + 1).map((b) => [a, b, 'utp'] as [string, string, Medium]));
    expect(shapes(desk(['router', 'router', 'router', 'router'], pairs)).map((s) => s.kind)).toEqual(['mesh']);
    expect(shapes(desk(['router', 'router', 'router', 'router'], pairs.slice(0, 5))).map((s) => s.kind)).toEqual(['partial-mesh']);
    const tree = desk(['switch', 'switch', 'pc', 'pc'], [['Switch', 'Switch 2', 'fibre'], ['Computer 1', 'Switch', 'utp'], ['Computer 2', 'Switch 2', 'utp']]);
    expect(words(tree)).toEqual(['Tree: stars around Switch and Switch 2, joined together.']);
    const hybrid = desk(['switch', 'pc', 'pc', 'pc'], [['Computer 1', 'Switch', 'utp'], ['Computer 1', 'Computer 2', 'coax'], ['Computer 2', 'Computer 3', 'coax']]);
    expect(shapes(hybrid).map((s) => s.kind)).toEqual(['hybrid']);
    const chain = desk(['pc', 'pc', 'pc'], [['Computer 1', 'Computer 2', 'utp'], ['Computer 2', 'Computer 3', 'utp']]);
    expect(shapes(chain).map((s) => s.kind)).toEqual(['other']);
    expect(shapes(desk(['pc', 'pc'], [['Computer 1', 'Computer 2', 'utp']])).map((s) => s.kind)).toEqual(['point']);
  });

  it('reads two separate networks as two', () => {
    expect(shapes(desk(['switch', 'pc', 'switch', 'pc'], [['Computer 1', 'Switch', 'utp'], ['Computer 2', 'Switch 2', 'utp']]))).toHaveLength(2);
  });
});

describe('packets', () => {
  it('goes through a switch to one port, and through a hub to all', () => {
    const s = trip(star('switch', 3), 'Computer 1', 'Computer 3');
    expect(s).toMatchObject({ reached: true, floods: [] });
    expect(s.says).toBe('Delivered: Computer 1 → Switch → Computer 3. The switch sent it out of one port only, the addressed device\'s.');
    const hub = star('hub', 3);
    const h = trip(hub, 'Computer 1', 'Computer 3');
    expect(h.reached).toBe(true);
    expect(h.floods).toEqual([link(hub, 'Computer 2', 'Hub')]);
    expect(h.says).toMatch(/Computer 2 also got a copy and threw it away/);
  });

  it('in a star, stops only at the cut cable', () => {
    let net = star('switch', 4);
    net = cutLink(net, link(net, 'Computer 2', 'Switch'));
    expect(trip(net, 'Computer 1', 'Computer 3').reached).toBe(true);
    const t = trip(net, 'Computer 1', 'Computer 2');
    expect(t).toMatchObject({ reached: false, stop: { at: id(net, 'Switch'), link: link(net, 'Computer 2', 'Switch') } });
    expect(t.says).toBe('Not delivered: the cable between Switch and Computer 2 is cut.');
    // The switch off stops all of them.
    expect(trip(power(star('switch', 4), id(net, 'Switch')), 'Computer 1', 'Computer 3').says).toBe('Not delivered: the switch is switched off.');
  });

  it('finds a hidden fault, and a new cable mends it', () => {
    let net = star('switch', 3);
    const l = link(net, 'Computer 3', 'Switch');
    net = { ...net, links: net.links.map((x) => (x.id === l ? { ...x, broken: true } : x)) };
    expect(trip(net, 'Computer 1', 'Computer 3').says).toBe('Not delivered: it left the switch and went no further: the cable to Computer 3 carries nothing. It is faulty.');
    net = renewLink(net, l);
    expect(trip(net, 'Computer 1', 'Computer 3').reached).toBe(true);
    expect(net.links.find((x) => x.id === l)).toMatchObject({ renewed: true });
  });

  it('on a bus: past computers that are off, but not at all with a break or an open end', () => {
    const b = bus(4);
    const t = trip(power(b, id(b, 'Computer 2')), 'Computer 1', 'Computer 4');
    expect(t).toMatchObject({ reached: true, path: [id(b, 'Computer 1'), id(b, 'Computer 2'), id(b, 'Computer 3'), id(b, 'Computer 4')] });
    expect(t.says).toMatch(/Every computer on the bus saw it pass/);
    const cut = cutLink(b, link(b, 'Computer 3', 'Computer 4'));
    expect(trip(cut, 'Computer 1', 'Computer 2')).toMatchObject({ reached: false });
    expect(trip(cut, 'Computer 1', 'Computer 2').says).toMatch(/the bus is down: the bus cable is cut between Computer 3 and Computer 4\. An open end/);
    expect(trip(takeOffTerminator(b, id(b, 'Computer 1')), 'Computer 3', 'Computer 4').says).toMatch(/no terminator at Computer 1's end/);
  });

  it('on a ring: one way round, and one break stops it all', () => {
    const ring = desk(['pc', 'pc', 'pc', 'pc'], [['Computer 1', 'Computer 2', 'utp'], ['Computer 2', 'Computer 3', 'utp'], ['Computer 3', 'Computer 4', 'utp'], ['Computer 4', 'Computer 1', 'utp']]);
    const round = trip(ring, 'Computer 1', 'Computer 4');
    expect(round.path.map((p) => ring.devices.find((d) => d.id === p)?.name)).toEqual(['Computer 1', 'Computer 2', 'Computer 3', 'Computer 4']);
    expect(trip(ring, 'Computer 4', 'Computer 1').path).toHaveLength(2);
    const cut = cutLink(ring, link(ring, 'Computer 3', 'Computer 4'));
    expect(trip(cut, 'Computer 1', 'Computer 2').says).toBe('Not delivered: the cable between Computer 3 and Computer 4 is cut. Everything on a ring goes all the way round, so one break stops the whole ring.');
    expect(trip(power(ring, id(ring, 'Computer 3')), 'Computer 1', 'Computer 2').reached).toBe(false);
  });

  it('in a mesh, finds another way round a cut', () => {
    const r = ['Router', 'Router 2', 'Router 3', 'Router 4'];
    let net = desk(['router', 'router', 'router', 'router', 'pc', 'pc'], [...r.flatMap((a, i) => r.slice(i + 1).map((b) => [a, b, 'utp'] as [string, string, Medium])), ['Computer 1', 'Router', 'utp'], ['Computer 2', 'Router 2', 'utp']]);
    net = cutLink(net, link(net, 'Router', 'Router 2'));
    const t = trip(net, 'Computer 1', 'Computer 2');
    expect(t.reached).toBe(true);
    // Computer 1, Router, a third router, Router 2, Computer 2.
    expect(t.path).toHaveLength(5);
  });

  it('is not passed on by a computer, and a modem shares nothing without a router', () => {
    const chain = desk(['pc', 'pc', 'pc'], [['Computer 1', 'Computer 2', 'utp'], ['Computer 2', 'Computer 3', 'utp']]);
    expect(trip(chain, 'Computer 1', 'Computer 2').reached).toBe(true);
    expect(trip(chain, 'Computer 1', 'Computer 3').says).toMatch(/goes through Computer 2, and a computer does not pass on packets meant for others/);
    const noRouter = desk(['switch', 'pc', 'modem', 'internet'], [['Computer 1', 'Switch', 'utp'], ['Modem', 'Switch', 'utp'], ['Modem', 'Internet', 'coax']]);
    expect(trip(noRouter, 'Computer 1', 'Internet').says).toMatch(/a modem gives one connection, for one device\. To share the internet among a network, put a router/);
    const direct = desk(['pc', 'modem', 'internet'], [['Computer 1', 'Modem', 'utp'], ['Modem', 'Internet', 'coax']]);
    expect(trip(direct, 'Computer 1', 'Internet').reached).toBe(true);
    expect(trip(desk(['pc', 'pc']), 'Computer 1', 'Computer 2').says).toMatch(/are not joined/);
  });

  it('crosses a router to the internet, and reaches a phone by Wi-Fi', () => {
    const net = desk(['switch', 'pc', 'router', 'modem', 'internet', 'wap', 'phone'], [
      ['Computer 1', 'Switch', 'utp'], ['Router', 'Switch', 'utp'], ['Router', 'Modem', 'utp'], ['Modem', 'Internet', 'fibre'], ['Access point', 'Switch', 'utp'], ['Phone', 'Access point', 'wifi'],
    ]);
    expect(trip(net, 'Computer 1', 'Internet').says).toMatch(/^Delivered: Computer 1 → Switch → Router → Modem → Internet\..*The router passed it from one network to the other\.$/);
    expect(trip(net, 'Phone', 'Internet').reached).toBe(true);
    expect(trip(power(net, id(net, 'Access point')), 'Phone', 'Computer 1').says).toBe('Not delivered: the access point is switched off.');
  });

  it('keeps packets sent until the network changes, but not across a change', () => {
    let net = star('switch', 2);
    net = sendPacket(net, id(net, 'Computer 1'), id(net, 'Computer 2')).net;
    expect(net.sent).toEqual([{ from: id(net, 'Computer 1'), to: id(net, 'Computer 2'), reached: true }]);
    expect(moveDevice(net, id(net, 'Switch'), 10, 10).sent).toHaveLength(1);
    expect(removeLink(net, net.links[0]!.id).sent).toEqual([]);
    expect(sendPacket(net, id(net, 'Computer 1'), id(net, 'Computer 1')).net.sent).toHaveLength(1);
  });
});
