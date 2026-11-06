import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleRecords, validateConnectorRecords } from '../src/lib/connector';
import { normalizeSearch, dictionaries } from '../src/lib/i18n';

const record = () => structuredClone(sampleRecords()[0]);

test('original part code and exact decimal amount survive validation unchanged', () => {
  const input = { ...record(), partNumber: '000123-AB/09', price: '12345678.90' };
  const result = validateConnectorRecords([input]);
  assert.equal(result.valid, true);
  assert.equal(result.records[0].partNumber, '000123-AB/09');
  assert.equal(result.records[0].price, '12345678.90');
  assert.equal(typeof result.records[0].price, 'string');
  assert.deepEqual(input, { ...record(), partNumber: '000123-AB/09', price: '12345678.90' });
});

test('ambiguous or numeric money, unsupported currency and absent tax flags are rejected', () => {
  for (const price of [49.5, '1,234', '1.234,50', '49.999', '-1.00', '1e3', 'NaN', '١٢.٥٠']) {
    const result = validateConnectorRecords([{ ...record(), price }]);
    assert.equal(result.valid, false, String(price));
    assert.ok(result.errors.some(e => e.field === 'price'));
  }
  for (const invalid of [{ currency: 'USD' }, { vatIncluded: undefined }]) {
    assert.equal(validateConnectorRecords([{ ...record(), ...invalid }]).valid, false);
  }
});

test('zero, unknown and preorder are distinct and inconsistent quantities are rejected', () => {
  for (const stock of [
    { stockStatus: 'in_stock', quantity: 5 },
    { stockStatus: 'out_of_stock', quantity: 0 },
    { stockStatus: 'unknown', quantity: null },
    { stockStatus: 'preorder', quantity: null },
  ]) {
    const result = validateConnectorRecords([{ ...record(), ...stock }]);
    assert.equal(result.valid, true);
    assert.equal(result.records[0].quantity, stock.quantity);
    assert.equal(result.records[0].stockStatus, stock.stockStatus);
  }
  for (const stock of [
    { stockStatus: 'in_stock', quantity: 0 },
    { stockStatus: 'out_of_stock', quantity: null },
    { stockStatus: 'unknown', quantity: 0 },
    { stockStatus: 'preorder', quantity: 8 },
    { stockStatus: 'in_stock', quantity: 0.5 },
    { stockStatus: 'in_stock', quantity: -1 },
  ]) assert.equal(validateConnectorRecords([{ ...record(), ...stock }]).valid, false);
});

test('incoming organization and connector identifiers cannot assign ownership', () => {
  for (const field of ['organizationId', 'organization_id', 'connectorId', 'connector_id']) {
    const result = validateConnectorRecords([{ ...record(), [field]: 'someone-else' }]);
    assert.equal(result.valid, false);
    assert.ok(result.errors.some(e => e.field === field && e.code === 'UNTRUSTED_OWNERSHIP'));
  }
});

test('duplicate event ids, unversioned records and unsupported operations fail with row errors', () => {
  const duplicate = validateConnectorRecords([record(), record()]);
  assert.equal(duplicate.valid, false);
  assert.ok(duplicate.errors.some(e => e.row === 2 && e.code === 'DUPLICATE_EVENT'));
  for (const change of [{ revision: 0 }, { revision: 1.5 }, { revision: Number.MAX_SAFE_INTEGER }, { schemaVersion: 2 }, { operation: 'delete' }]) {
    const result = validateConnectorRecords([{ ...record(), ...change }]);
    assert.equal(result.valid, false);
    assert.ok(result.errors.every(e => e.row === 1));
  }
});

test('empty, malformed and oversized batches do not become authoritative snapshots', () => {
  for (const input of [null, {}, [], Array.from({ length: 101 }, () => record())]) {
    const result = validateConnectorRecords(input);
    assert.equal(result.valid, false);
    assert.equal(result.accepted, 0);
  }
  const result = validateConnectorRecords([record(), null]);
  assert.equal(result.valid, false);
  assert.equal(result.accepted, 1);
  assert.equal(result.rejected, 1);
  assert.ok(result.errors.some(e => e.row === 2));
});

test('Arabic and Persian search digits match original codes without losing leading zeros', () => {
  assert.equal(normalizeSearch(' ٠٠١٢٣٤-AB '), '001234-ab');
  assert.equal(normalizeSearch('۰۰۱۲۳۴-AB'), '001234-ab');
  assert.equal(normalizeSearch('001234-AB'), '001234-ab');
  assert.notEqual(normalizeSearch('001234-AB'), normalizeSearch('1234-AB'));
});

test('all three interface dictionaries cover the same nonempty translation keys', () => {
  const keys = Object.keys(dictionaries.en).sort();
  for (const locale of ['ar', 'ru'] as const) {
    assert.deepEqual(Object.keys(dictionaries[locale]).sort(), keys);
    assert.ok(Object.values(dictionaries[locale]).every(v => typeof v === 'string' && v.trim().length > 0));
  }
});

 test('source timestamps require an explicit timezone and a real calendar date', () => {
  for (const sourceUpdatedAt of ['2026-11-05T12:00:00', '2026-02-31T12:00:00.000Z', 'not-a-date']) {
    const result = validateConnectorRecords([{ ...record(), sourceUpdatedAt }]);
    assert.equal(result.valid, false, sourceUpdatedAt);
    assert.ok(result.errors.some(e => e.field === 'sourceUpdatedAt'));
  }
  assert.equal(validateConnectorRecords([{ ...record(), sourceUpdatedAt: '2026-11-05T15:00:00+03:00' }]).valid, true);
});
