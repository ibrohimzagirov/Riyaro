import assert from 'node:assert/strict';
import test from 'node:test';
import { formatDate, formatItemCount, formatMoney, formatNumber, formatOfferCount, formatRelativeDate } from '../src/lib/format';
import type { Locale } from '../src/lib/i18n';

const locales: Locale[] = ['ar', 'en', 'ru'];

test('offer counts use Arabic, English and Russian plural forms', () => {
  const counts = [0, 1, 2, 3, 11, 100];
  assert.deepEqual(counts.map(count => formatOfferCount(count, 'ar')), ['لا عروض', 'عرض واحد', 'عرضان', '3 عروض', '11 عرضًا', '100 عرض']);
  assert.deepEqual(counts.map(count => formatOfferCount(count, 'en')), ['0 offers', '1 offer', '2 offers', '3 offers', '11 offers', '100 offers']);
  assert.deepEqual(counts.map(count => formatOfferCount(count, 'ru')), ['0 предложений', '1 предложение', '2 предложения', '3 предложения', '11 предложений', '100 предложений']);
  assert.equal(formatOfferCount(21, 'ru'), '21 предложение');
  assert.equal(formatOfferCount(22, 'ru'), '22 предложения');
});

test('cart and request item counts use Arabic, English and Russian plural forms', () => {
  const counts = [0, 1, 2, 3, 11, 100];
  assert.deepEqual(counts.map(count => formatItemCount(count, 'ar')), ['لا أصناف', 'صنف واحد', 'صنفان', '3 أصناف', '11 صنفًا', '100 صنف']);
  assert.deepEqual(counts.map(count => formatItemCount(count, 'en')), ['0 items', '1 item', '2 items', '3 items', '11 items', '100 items']);
  assert.deepEqual(counts.map(count => formatItemCount(count, 'ru')), ['0 позиций', '1 позиция', '2 позиции', '3 позиции', '11 позиций', '100 позиций']);
});

test('display amounts retain cents even beyond floating point precision', () => {
  assert.equal(formatMoney('9007199254740993.07', 'en'), '9,007,199,254,740,993.07');
  assert.equal(formatMoney('38.50', 'ar'), '38.50');
  assert.equal(formatMoney('38.5', 'ru'), '38,50');
  assert.equal(formatMoney('0.00', 'en'), '0.00');
  for (const value of ['', 'unknown', '1e3', '1,234', '38.555']) assert.equal(formatMoney(value, 'en'), '—');
  for (const locale of locales) {
    assert.doesNotMatch(formatNumber(1234, locale), /[٠-٩۰-۹]/);
    assert.doesNotMatch(formatMoney('1234.50', locale), /[٠-٩۰-۹]/);
  }
});

test('dates cross midnight in Riyadh and stay Gregorian with Latin digits', () => {
  const value = '2026-11-05T21:05:00.000Z';
  assert.match(formatDate(value, 'en'), /Nov 6, 2026.*12:05/);
  assert.match(formatDate(value, 'ru'), /6 нояб.*2026.*00:05/);
  for (const locale of locales) {
    assert.match(formatDate(value, locale), /2026/);
    assert.doesNotMatch(formatDate(value, locale), /[٠-٩۰-۹]/);
    assert.equal(formatDate('unknown', locale), '—');
    assert.equal(formatDate('', locale), '—');
  }
});

test('unknown and future checks do not claim fresh stock', () => {
  const now = Date.parse('2026-11-05T12:00:00.000Z');
  assert.equal(formatRelativeDate('2026-11-05T09:00:00.000Z', 'en', now), '3 hours ago');
  assert.equal(formatRelativeDate('2026-11-05T09:00:00.000Z', 'ru', now), '3 часа назад');
  assert.equal(formatRelativeDate('2026-11-05T09:00:00.000Z', 'ar', now), 'قبل 3 ساعات');
  for (const locale of locales) {
    const unknown = formatRelativeDate(null, locale, now);
    assert.equal(formatRelativeDate('invalid', locale, now), unknown);
    assert.equal(formatRelativeDate('2026-11-05T12:00:01.000Z', locale, now), unknown);
    assert.equal(formatRelativeDate('2026-11-05T09:00:00.000Z', locale, NaN), unknown);
    assert.notEqual(formatRelativeDate('2026-11-05T12:00:00.000Z', locale, now), unknown);
  }
});
