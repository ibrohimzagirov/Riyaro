export type LocalizedName = { ar: string; en: string; ru: string };
export type StockStatus = 'in_stock' | 'out_of_stock' | 'unknown' | 'preorder';
export type Category = 'filters' | 'brakes' | 'engine' | 'electrical' | 'suspension';
export type ConnectorRecord = {
  schemaVersion: 1;
  eventId: string;
  revision: number;
  externalOfferId: string;
  warehouseId: string;
  partNumber: string;
  brand: string;
  name: LocalizedName;
  category: Category;
  price: string;
  currency: 'SAR';
  vatIncluded: boolean;
  quantity: number | null;
  stockStatus: StockStatus;
  sourceUpdatedAt: string;
  operation: 'upsert';
};
export type FieldError = { row: number; field: string; code: string };
export type ValidationResult = { valid: boolean; total: number; accepted: number; rejected: number; errors: FieldError[]; records: ConnectorRecord[] };
const categories: Category[] = ['filters', 'brakes', 'engine', 'electrical', 'suspension'];
const stocks: StockStatus[] = ['in_stock', 'out_of_stock', 'unknown', 'preorder'];
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

function validTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() || hour > 23 || minute > 59 || second > 59) return false;
  if (m[7] !== 'Z') {
    const [zoneHour, zoneMinute] = m[7].slice(1).split(':').map(Number);
    if (zoneHour > 14 || zoneMinute > 59 || (zoneHour === 14 && zoneMinute !== 0)) return false;
  }
  return Number.isFinite(Date.parse(value));
}

/** Version 1 deliberately supports only synthetic delta upserts: absence never deletes. */
export function validateConnectorRecords(input: unknown): ValidationResult {
  const errors: FieldError[] = [];
  const records: ConnectorRecord[] = [];
  if (!Array.isArray(input) || input.length < 1 || input.length > 100) {
    return { valid: false, total: Array.isArray(input) ? input.length : 0, accepted: 0, rejected: Array.isArray(input) ? input.length : 0, errors: [{ row: 0, field: 'records', code: 'RECORD_LIMIT' }], records };
  }
  const eventIds = new Set<string>();
  for (let i = 0; i < input.length; i++) {
    const row = i + 1;
    const value = input[i];
    const start = errors.length;
    const issue = (field: string, code: string) => errors.push({ row, field, code });
    if (!object(value)) { issue('record', 'INVALID_RECORD'); continue; }
    const bounded = (field: string, max = 120) => {
      const val = value[field];
      if (typeof val !== 'string' || !val.trim() || val.length > max || /[\u0000-\u001f]/u.test(val)) issue(field, 'INVALID_TEXT');
    };
    for (const field of ['eventId', 'externalOfferId', 'warehouseId', 'partNumber', 'brand']) bounded(field);
    for (const field of ['organizationId', 'organization_id', 'connectorId', 'connector_id']) if (field in value) issue(field, 'UNTRUSTED_OWNERSHIP');
    if (value.schemaVersion !== 1) issue('schemaVersion', 'UNSUPPORTED_SCHEMA');
    if (!Number.isSafeInteger(value.revision) || Number(value.revision) < 1 || Number(value.revision) > 2147483647) issue('revision', 'INVALID_REVISION');
    if (typeof value.eventId === 'string') {
      if (eventIds.has(value.eventId)) issue('eventId', 'DUPLICATE_EVENT');
      eventIds.add(value.eventId);
    }
    if (!object(value.name)) issue('name', 'INVALID_NAME');
    else for (const lang of ['ar', 'en', 'ru']) {
      if (typeof value.name[lang] !== 'string' || !String(value.name[lang]).trim() || String(value.name[lang]).length > 180) issue('name.' + lang, 'INVALID_NAME');
    }
    if (!categories.includes(value.category as Category)) issue('category', 'INVALID_CATEGORY');
    // Decimal strings only; neither binary floating point nor ambiguous localized separators enter storage.
    if (typeof value.price !== 'string' || !/^(0|[1-9]\d{0,7})\.\d{2}$/.test(value.price)) issue('price', 'INVALID_PRICE');
    if (value.currency !== 'SAR') issue('currency', 'UNSUPPORTED_CURRENCY');
    if (typeof value.vatIncluded !== 'boolean') issue('vatIncluded', 'INVALID_TAX');
    if (!stocks.includes(value.stockStatus as StockStatus)) issue('stockStatus', 'INVALID_STOCK');
    const quantityOk = value.quantity === null || (Number.isSafeInteger(value.quantity) && Number(value.quantity) >= 0 && Number(value.quantity) <= 1000000);
    if (!quantityOk) issue('quantity', 'INVALID_QUANTITY');
    else if ((value.stockStatus === 'in_stock' && (value.quantity === null || Number(value.quantity) < 1)) ||
      (value.stockStatus === 'out_of_stock' && value.quantity !== 0) ||
      (value.stockStatus === 'unknown' && value.quantity !== null) ||
      (value.stockStatus === 'preorder' && value.quantity !== null && value.quantity !== 0)) issue('quantity', 'STOCK_QUANTITY_MISMATCH');
    if (!validTimestamp(value.sourceUpdatedAt)) issue('sourceUpdatedAt', 'INVALID_DATE');
    if (value.operation !== 'upsert') issue('operation', 'UNSUPPORTED_OPERATION');
    if (errors.length === start) {
      // Explicit copy excludes unrecognized fields and preserves the original part number exactly.
      records.push({ schemaVersion: 1, eventId: value.eventId as string, revision: value.revision as number,
        externalOfferId: value.externalOfferId as string, warehouseId: value.warehouseId as string,
        partNumber: value.partNumber as string, brand: value.brand as string, name: { ar: (value.name as LocalizedName).ar, en: (value.name as LocalizedName).en, ru: (value.name as LocalizedName).ru },
        category: value.category as Category, price: value.price as string, currency: 'SAR', vatIncluded: value.vatIncluded as boolean,
        quantity: value.quantity as number | null, stockStatus: value.stockStatus as StockStatus,
        sourceUpdatedAt: new Date(value.sourceUpdatedAt as string).toISOString(), operation: 'upsert' });
    }
  }
  return { valid: errors.length === 0, total: input.length, accepted: records.length, rejected: input.length - records.length, errors, records };
}

export function sampleRecords(): ConnectorRecord[] {
  return [{ schemaVersion: 1, eventId: 'sample-filter-002', revision: 2, externalOfferId: 'local-filter-001', warehouseId: 'main', partNumber: '001234-AB', brand: 'NurTech Demo',
    name: { ar: 'فلتر زيت تجريبي', en: 'Demo oil filter', ru: 'Учебный масляный фильтр' }, category: 'filters', price: '49.50', currency: 'SAR', vatIncluded: true,
    quantity: 8, stockStatus: 'in_stock', sourceUpdatedAt: '2026-11-05T12:00:00.000Z', operation: 'upsert' }];
}
