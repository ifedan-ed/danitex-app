import { metreBridgeTask, potentiometerTask } from '@/features/labs/bench/fixtures';
import {
  balanceLength, divisionsOf, galvanometerAmps, isScraped, needleSays, newWire, ohmsAlong, rowsOf, scrape, scrapes, swingOf, type Setup,
} from '@/features/labs/bench/slideWire';

// The slide-wire bench's rules on the phone, ported from
// web/src/labs/slideWire.test.ts (vitest to jest) with the same numbers as
// internal/qbank/practical_lab_slidewire_test.go: the phone, the website
// and the server must agree.

const bridge = metreBridgeTask().lab!.slide_wire!;
const pot = potentiometerTask().lab!.slide_wire!;
const wire = newWire();
const set = (r: number, more: Partial<Setup> = {}): Setup => ({ r, across: true, driver: true, protectedG: false, cell: 'right', ...more });
const ua = (lab: typeof bridge, s: Setup, at: number, w = wire) => galvanometerAmps(lab, w, s, at) * 1e6;

describe('the slide wire', () => {
  it('balances where the server says', () => {
    expect(balanceLength(bridge, 8, true)).toBeCloseTo(100 / 3, 12);
    expect(balanceLength(bridge, 4, true)).toBeCloseTo(50, 12);
    expect(balanceLength(pot, 0, false)).toBeCloseTo(76.875, 12);
    expect(balanceLength(pot, 2, true)).toBeCloseTo(48.046875, 12);
    expect(balanceLength({ ...pot, cell_emf: 2.5 }, 0, false)).toBe(Infinity);
  });

  it('solves the circuit for the galvanometer current, as the server does', () => {
    expect(ua(bridge, set(4), 50)).toBeCloseTo(0, 6);
    expect(ua(bridge, set(4), 50.1)).toBeCloseTo(36.371905384062764, 6);
    expect(ua(bridge, set(4, { protectedG: true }), 50.1)).toBeCloseTo(0.3814982871289531, 6);
    expect(ua(bridge, set(2, { protectedG: true }), 0)).toBeCloseTo(-253.39620876379067, 4);
    expect(ua(bridge, set(2), 0)).toBeCloseTo(-24914.347235244128, 1);
    expect(ua(pot, set(1, { across: false }), 76.975)).toBeCloseTo(37.5474636901707, 6);
    expect(ua(pot, set(2, { protectedG: true }), 48.046875 - 0.1)).toBeCloseTo(-0.3862446678150594, 6);
    expect(ua(pot, set(1, { across: false, protectedG: true }), 0)).toBeCloseTo(-296.95904179170924, 4);
    expect(ua(pot, set(1, { across: false, protectedG: true }), 100)).toBeCloseTo(89.32735218153887, 4);
  });

  it('shows no balance anywhere with the cell the wrong way round, and nothing with it unjoined or the bridge unpowered', () => {
    const rev = set(1, { across: false, protectedG: true, cell: 'reversed' });
    expect(Math.sign(ua(pot, rev, 1))).toBe(Math.sign(ua(pot, rev, 99)));
    for (let at = 0; at <= 100; at += 5) expect(Math.abs(divisionsOf(pot, galvanometerAmps(pot, wire, rev, at)))).toBeGreaterThan(5);
    expect(ua(pot, set(1, { cell: 'none' }), 30)).toBe(0);
    expect(ua(bridge, set(4, { driver: false }), 30)).toBe(0);
  });

  it('says the needle as the eye sees it: still under a fifth of a division, then a kick, a swing, the stop', () => {
    expect(swingOf(bridge, 0.19)).toBe('still');
    expect(swingOf(bridge, -1.5)).toBe('kick');
    expect(swingOf(bridge, 12)).toBe('swing');
    expect(swingOf(bridge, -31)).toBe('stop');
    expect(needleSays(bridge, -1.5)).toBe('The needle moves a little to the left.');
    // With the protective resistor in, the needle looks still a centimetre either side of balance.
    const still = (at: number) => swingOf(bridge, divisionsOf(bridge, galvanometerAmps(bridge, wire, set(4, { protectedG: true }), at)));
    expect(still(49)).toBe('still');
    expect(still(48.9)).toBe('kick');
    expect(still(50.1)).toBe('still');
    // Shorted, a millimetre off swings it nearly two divisions.
    expect(divisionsOf(bridge, galvanometerAmps(bridge, wire, set(4), 50.1))).toBeCloseTo(1.82, 2);
  });

  it('scrapes the wire where the jockey is dragged, and the balance moves', () => {
    expect(isScraped(wire)).toBe(false);
    const worn = scrape(wire, 400, 700);
    expect(isScraped(worn)).toBe(true);
    expect(scrapes(worn)).toEqual([{ from: 400, to: 700, depth: expect.closeTo(1 / 6, 9) as number }]);
    expect(ohmsAlong(bridge, worn, 100)).toBeCloseTo(4 * 1.03, 12);
    // The R = 4 balance, 50.0 cm on a new wire: the scrape puts 1 cm's worth
    // more resistance before it and 2 cm's after, so the needle now reverses
    // near 50.45 cm, outside the 0.2 cm a balance length is marked to.
    const s = set(4);
    let at = 45;
    while (ua(bridge, s, at + 0.1, worn) < 0) at = Math.round((at + 0.1) * 10) / 10;
    expect(at).toBeGreaterThan(50.3);
    expect(at).toBeLessThan(50.6);
  });

  it('reads the resistances the table gives', () => {
    expect(rowsOf(metreBridgeTask(), bridge).map((r) => r.r)).toEqual([2, 4, 6, 8, 10, 12]);
    expect(rowsOf(potentiometerTask(), pot)[6]).toEqual({ row: 6, r: 10, shown: '10.0' });
  });
});
