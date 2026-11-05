import { normalizeSearch } from './i18n';

export function parseCartQuantity(value: string): number | null {
  const normalized = normalizeSearch(value);
  return /^\d+$/.test(normalized) && Number(normalized) >= 1 && Number(normalized) <= 999 ? Number(normalized) : null;
}

/** Decimal strings only: accept ordinary local entry without binary rounding or thousands separators. */
export function normalizeQuotePrice(value: string): string | null {
  const normalized = normalizeSearch(value).replace(/٫/g, '.').replace(/,/g, '.');
  const match = /^(\d{1,8})(?:\.(\d{0,2}))?$/.exec(normalized);
  return match ? `${BigInt(match[1])}.${(match[2] ?? '').padEnd(2, '0')}` : null;
}

export class CartQuantityError extends Error {
  constructor(public lineId: string) { super('cartQuantityError'); }
}
type QuantityCart = { version: number; items: { lineId: string; quantity: number }[] };
/** Validate the entire edit first; each save must use the version returned by the previous save. */
export async function saveCartQuantities<T extends QuantityCart>(cart: T, drafts: Record<string, string>, save: (lineId: string, quantity: number, current: T) => Promise<T>): Promise<T> {
  const changes: { lineId: string; quantity: number }[] = [];
  for (const item of cart.items) {
    const quantity = parseCartQuantity(drafts[item.lineId] ?? String(item.quantity));
    if (quantity === null) throw new CartQuantityError(item.lineId);
    if (quantity !== item.quantity) changes.push({ lineId: item.lineId, quantity });
  }
  let current = cart;
  for (const item of changes) current = await save(item.lineId, item.quantity, current);
  return current;
}
