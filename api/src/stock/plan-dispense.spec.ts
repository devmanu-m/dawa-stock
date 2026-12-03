import { DispensePlan, planDispense, StockBatch } from './plan-dispense';

const DAY_MS = 24 * 60 * 60 * 1000;
const today = new Date('2026-12-01T09:00:00Z');
const inDays = (days: number) => new Date(today.getTime() + days * DAY_MS);
const batch = (id: number, batchNumber: string, quantity: number, days: number): StockBatch => ({
  id,
  batchNumber,
  quantity,
  expiryDate: inDays(days),
});

// The plan as [batch number, quantity] pairs. Fails the test if there is no plan.
function taken(plan: DispensePlan): [string, number][] {
  if (!plan.ok) throw new Error(`Expected a plan but got ${plan.reason}`);
  return plan.lines.map((line) => [line.batchNumber, line.quantity]);
}

describe('planDispense', () => {
  it('takes exactly one batch when it matches', () => {
    expect(taken(planDispense([batch(1, 'A', 30, 25)], 30, today))).toEqual([['A', 30]]);
  });

  it('takes part of a batch', () => {
    expect(taken(planDispense([batch(1, 'A', 30, 25)], 10, today))).toEqual([['A', 10]]);
  });

  it('splits across batches, earliest expiry first', () => {
    const batches = [batch(1, 'A', 30, 25), batch(2, 'B', 200, 300)];
    expect(taken(planDispense(batches, 50, today))).toEqual([
      ['A', 30],
      ['B', 20],
    ]);
  });

  it('uses the earliest expiry first even when the input is in another order', () => {
    const batches = [batch(2, 'B', 200, 300), batch(1, 'A', 30, 25)];
    expect(taken(planDispense(batches, 50, today))).toEqual([
      ['A', 30],
      ['B', 20],
    ]);
  });

  it('skips an expired batch', () => {
    const batches = [batch(1, 'OLD', 30, -15), batch(2, 'B', 90, 200)];
    expect(taken(planDispense(batches, 40, today))).toEqual([['B', 40]]);
  });

  it('does not count expired stock as available', () => {
    const batches = [batch(1, 'OLD', 30, -15), batch(2, 'B', 90, 200)];
    const plan = planDispense(batches, 100, today);
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.reason).toBe('INSUFFICIENT_STOCK');
      expect(plan.available).toBe(90);
    }
  });

  it('treats a batch that expires right now as expired', () => {
    const plan = planDispense([batch(1, 'A', 30, 0)], 1, today);
    expect(plan.ok).toBe(false);
  });

  it('refuses when there is not enough stock', () => {
    const batches = [batch(1, 'A', 30, 25), batch(2, 'B', 200, 300)];
    const plan = planDispense(batches, 500, today);
    expect(plan.ok).toBe(false);
    if (!plan.ok) {
      expect(plan.reason).toBe('INSUFFICIENT_STOCK');
      expect(plan.available).toBe(230);
      expect(plan.requested).toBe(500);
      expect(plan.message).toContain('230');
    }
  });

  it('refuses on an empty shelf', () => {
    const plan = planDispense([], 1, today);
    expect(plan.ok).toBe(false);
    if (!plan.ok) expect(plan.available).toBe(0);
  });

  it('ignores batches with no units left', () => {
    const batches = [batch(1, 'EMPTY', 0, 25), batch(2, 'B', 20, 300)];
    expect(taken(planDispense(batches, 15, today))).toEqual([['B', 15]]);
  });

  it('rejects invalid quantities', () => {
    for (const bad of [0, -5, 1.5, NaN]) {
      const plan = planDispense([batch(1, 'A', 30, 25)], bad, today);
      expect(plan.ok).toBe(false);
      if (!plan.ok) expect(plan.reason).toBe('INVALID_QUANTITY');
    }
  });

  it('does not change the batches it is given', () => {
    const batches = [batch(2, 'B', 200, 300), batch(1, 'A', 30, 25)];
    const before = JSON.stringify(batches);
    planDispense(batches, 50, today);
    expect(JSON.stringify(batches)).toBe(before);
  });

  it('breaks ties on the expiry date by batch id', () => {
    const batches = [batch(5, 'X', 10, 50), batch(3, 'Y', 10, 50)];
    expect(taken(planDispense(batches, 15, today))).toEqual([
      ['Y', 10],
      ['X', 5],
    ]);
  });
});