export interface StockBatch {
  id: number;
  batchNumber: string;
  quantity: number;
  expiryDate: Date;
}

export interface DispenseLine {
  batchId: number;
  batchNumber: string;
  quantity: number;
  expiryDate: Date;
}

export type DispensePlan =
  | { ok: true; total: number; lines: DispenseLine[] }
  | {
      ok: false;
      reason: 'INVALID_QUANTITY' | 'INSUFFICIENT_STOCK';
      requested: number;
      available: number;
      message: string;
    };

/**
 * Decides which batches to take stock from (first-expiry-first-out, "FEFO").
 * - Expired batches and empty batches are never used.
 * - The batch that expires first is used first, and a request can be split across batches.
 * - If there is not enough in-date stock, nothing is planned and the reason is returned.
 * Pure function: no database and no clock (today is passed in), and the input is not changed.
 */
export function planDispense(
  batches: readonly StockBatch[],
  quantity: number,
  today: Date,
): DispensePlan {
  if (!Number.isInteger(quantity) || quantity < 1) {
    return {
      ok: false,
      reason: 'INVALID_QUANTITY',
      requested: quantity,
      available: 0,
      message: 'Quantity must be a whole number of 1 or more',
    };
  }

  // filter() makes a new array, so sorting it leaves the caller's array alone
  const usable = batches
    .filter((batch) => batch.quantity > 0 && batch.expiryDate.getTime() > today.getTime())
    .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime() || a.id - b.id);

  const available = usable.reduce((sum, batch) => sum + batch.quantity, 0);
  if (available < quantity) {
    return {
      ok: false,
      reason: 'INSUFFICIENT_STOCK',
      requested: quantity,
      available,
      message: `Only ${available} in-date units available, but ${quantity} requested`,
    };
  }

  const lines: DispenseLine[] = [];
  let remaining = quantity;
  for (const batch of usable) {
    if (remaining === 0) break;
    const take = Math.min(batch.quantity, remaining);
    lines.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      quantity: take,
      expiryDate: batch.expiryDate,
    });
    remaining -= take;
  }

  return { ok: true, total: quantity, lines };
}