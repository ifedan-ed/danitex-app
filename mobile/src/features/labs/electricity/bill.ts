// Copied from web/src/electricity (same file name); keep the two in step.
// Changed here: thousands commas by format.ts, not toLocaleString.
import { grouped } from './format';

// A household's electricity for a month: what each appliance uses and
// what it costs at a tariff in naira per kilowatt-hour.

export interface Appliance { name: string; watts: number; count: number; hours: number }

// A small flat, to start from. The hours are a day's use; the fridge's
// are the hours its motor runs, not the hours it is plugged in.
export const household: readonly Appliance[] = [
  { name: 'LED lamps', watts: 10, count: 5, hours: 6 },
  { name: 'Ceiling fans', watts: 75, count: 2, hours: 10 },
  { name: 'Television', watts: 100, count: 1, hours: 5 },
  { name: 'Fridge (motor running)', watts: 150, count: 1, hours: 8 },
  { name: 'Electric iron', watts: 1000, count: 1, hours: 0.5 },
];

export const DAYS = 30;
export const TARIFF = 70;

// Kilowatt-hours in a day: kW × hours.
export const unitsPerDay = (a: Appliance) => (a.watts * a.count * a.hours) / 1000;

export function bill(list: readonly Appliance[], days: number, tariff: number): { perDay: number; units: number; cost: number } {
  const perDay = list.reduce((sum, a) => sum + unitsPerDay(a), 0);
  return { perDay, units: perDay * days, cost: perDay * days * tariff };
}

// Hours in a day as typed: nothing or nonsense is none, and a day has 24.
export function hoursTyped(typed: string): number {
  const h = Number(typed);
  return Number.isFinite(h) ? Math.min(24, Math.max(0, h)) : 0;
}

export const naira = (n: number) => `₦${grouped(n, 2)}`;
