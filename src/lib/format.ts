import type { Locale } from './i18n';

const locales: Record<Locale, string> = { ar: 'ar-SA', en: 'en-US', ru: 'ru-RU' };
const unknownFreshness: Record<Locale, string> = {
  ar: 'وقت التحقق غير معروف',
  en: 'Check time unknown',
  ru: 'Время проверки неизвестно',
};

/** Display formatting only: source identifiers and decimal amounts remain unchanged. */
export function formatNumber(value: number, locale: Locale): string {
  return Number.isFinite(value)
    ? new Intl.NumberFormat(locales[locale], { numberingSystem: 'latn' }).format(value)
    : '—';
}

export function formatMoney(value: string | null | undefined, locale: Locale): string {
  const match = typeof value==='string'?/^(\d+)(?:\.(\d{1,2}))?$/.exec(value):null;
  if (!match) return '—';
  // Format the whole amount as BigInt so display does not lose decimal precision.
  return new Intl.NumberFormat(locales[locale], {
    numberingSystem: 'latn', minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).formatToParts(BigInt(match[1])).map(part =>
    part.type === 'fraction' ? (match[2] ?? '').padEnd(2, '0') : part.value,
  ).join('');
}

export function formatDate(value: string, locale: Locale): string {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locales[locale], {
    calendar: 'gregory', numberingSystem: 'latn', timeZone: 'Asia/Riyadh',
    dateStyle: 'medium', timeStyle: 'short',
  }).format(date);
}

export function formatOfferCount(value: number, locale: Locale): string {
  const count = formatNumber(value, locale);
  const plural = new Intl.PluralRules(locales[locale]).select(value);
  if (locale === 'ar') {
    if (plural === 'zero') return 'لا عروض';
    if (plural === 'one') return 'عرض واحد';
    if (plural === 'two') return 'عرضان';
    return `${count} ${plural === 'few' ? 'عروض' : plural === 'many' ? 'عرضًا' : 'عرض'}`;
  }
  if (locale === 'ru') {
    return `${count} ${plural === 'one' ? 'предложение' : plural === 'few' ? 'предложения' : 'предложений'}`;
  }
  return `${count} ${plural === 'one' ? 'offer' : 'offers'}`;
}

export function formatItemCount(value: number, locale: Locale): string {
  const count = formatNumber(value, locale);
  const plural = new Intl.PluralRules(locales[locale]).select(value);
  if (locale === 'ar') {
    if (plural === 'zero') return 'لا أصناف';
    if (plural === 'one') return 'صنف واحد';
    if (plural === 'two') return 'صنفان';
    return `${count} ${plural === 'few' ? 'أصناف' : plural === 'many' ? 'صنفًا' : 'صنف'}`;
  }
  if (locale === 'ru') {
    return `${count} ${plural === 'one' ? 'позиция' : plural === 'few' ? 'позиции' : 'позиций'}`;
  }
  return `${count} ${plural === 'one' ? 'item' : 'items'}`;
}

/** A future timestamp cannot establish that stock was recently checked. */
export function formatRelativeDate(value: string | null, locale: Locale, now: number): string {
  const checkedAt = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(checkedAt) || !Number.isFinite(now) || checkedAt > now) return unknownFreshness[locale];
  const seconds = Math.floor((now - checkedAt) / 1000);
  const [unit, size]: [Intl.RelativeTimeFormatUnit, number] = seconds >= 86400
    ? ['day', 86400] : seconds >= 3600 ? ['hour', 3600] : seconds >= 60 ? ['minute', 60] : ['second', 1];
  return new Intl.RelativeTimeFormat(`${locales[locale]}-u-nu-latn`, { numeric: 'auto' })
    .format(-Math.floor(seconds / size), unit);
}
