// Copied from web/src/electricity/bill.test.ts; keep the two in step.
import { DAYS, TARIFF, bill, hoursTyped, household, naira, unitsPerDay } from '@/features/labs/electricity/bill';

describe('the electricity bill', () => {
  it('counts each appliance in kilowatt-hours a day: kW × hours', () => {
    // 5 × 10 W × 6 h = 0.3; 2 × 75 W × 10 h = 1.5; 100 W × 5 h = 0.5; 150 W × 8 h = 1.2; 1000 W × ½ h = 0.5.
    expect(household.map(unitsPerDay)).toEqual([0.3, 1.5, 0.5, 1.2, 0.5]);
  });

  it('is units × tariff: 4 kWh a day, 120 kWh in 30 days, ₦8,400 at ₦70', () => {
    const b = bill(household, DAYS, TARIFF);
    expect(b.perDay).toBeCloseTo(4);
    expect(b.units).toBeCloseTo(120);
    expect(b.cost).toBeCloseTo(8400);
    expect(naira(b.cost)).toBe('₦8,400');
    expect(bill(household, 30, 225).cost).toBeCloseTo(27000);
    expect(bill([], 30, 70)).toEqual({ perDay: 0, units: 0, cost: 0 });
  });

  it('reads typed hours, within a day', () => {
    expect(hoursTyped('2.5')).toBe(2.5);
    expect(hoursTyped('')).toBe(0);
    expect(hoursTyped('lots')).toBe(0);
    expect(hoursTyped('30')).toBe(24);
    expect(hoursTyped('-1')).toBe(0);
  });
});
