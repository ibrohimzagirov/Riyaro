import {demoVinOffers} from './demo-vin-fixtures';
export type ComparisonIdentity = {
  condition: 'new' | 'used' | 'remanufactured';
  saleUnit: 'piece' | 'set';
  packQuantity: number;
  variant: string;
};
type Comparable = { id: string; brand: string; partNumber: string; category: string; partKind?:string; comparisonIdentity?: ComparisonIdentity | null };

/** Explicit definitions for our synthetic fixtures, never inferred for imported stock. */
export function fixtureComparison(offer: Comparable): ComparisonIdentity | null {
  const families = [
    ...demoVinOffers.map(offer => ({ ids: [offer.id], brand: offer.brand, part: offer.partNumber, category: offer.category, unit: offer.unit })),
    { ids: ['fixture-10'], brand: 'Bosch', part: '0092-S40-240', category: 'electrical', unit: 'piece' as const },
    { ids: ['fixture-1','fixture-2','fixture-3'], brand: 'Toyota', part: '04152-YZZA6', category: 'filters', unit: 'piece' as const },
    { ids: ['fixture-4','fixture-5'], brand: 'Bosch', part: '0986-494-520', category: 'brakes', unit: 'set' as const },
    { ids: ['fixture-6','fixture-7'], brand: 'Denso', part: 'SK20R11', category: 'engine', unit: 'piece' as const },
  ];
  const family = families.find(f => f.ids.includes(offer.id) && f.brand === offer.brand && f.part === offer.partNumber && f.category === offer.category);
  return family ? { condition:'new', saleUnit:family.unit, packQuantity:1, variant:'synthetic-standard' } : null;
}

/** Missing condition, packaging or modification means separate offers, not assumed equivalence. */
export function groupOffers<T extends Comparable>(offers: T[]): { key: string; offers: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const offer of offers) {
    const identity = offer.comparisonIdentity;
    const complete = identity && ['new','used','remanufactured'].includes(identity.condition) &&
      ['piece','set'].includes(identity.saleUnit) && Number.isSafeInteger(identity.packQuantity) &&
      identity.packQuantity > 0 && identity.variant?.trim() && offer.brand.trim() && offer.partNumber.trim();
    const key = complete
      ? JSON.stringify([offer.brand.trim().toUpperCase(), offer.partNumber.trim().toUpperCase(), offer.category, offer.partKind??'unspecified', identity.condition, identity.saleUnit, identity.packQuantity, identity.variant])
      : JSON.stringify(['offer', offer.id]);
    const rows = groups.get(key);
    if (rows) rows.push(offer); else groups.set(key, [offer]);
  }
  return [...groups].map(([key, rows]) => ({ key, offers: rows }));
}
