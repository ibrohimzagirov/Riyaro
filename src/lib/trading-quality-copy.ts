import type { Locale } from './i18n';
import type { ComparisonIdentity } from './catalog-comparison';
import { formatNumber } from './format';
const ru = {
  loadMore: 'Показать ещё', openRequest: 'Открыть запрос', quantityPending: 'Перед проверкой все изменения количества будут сохранены.', quantityInvalid: 'Укажите целое количество от 1 до 999.', priceInvalid: 'Укажите цену, например 43 или 43,50. Не больше двух знаков после запятой.', quantitySaving: 'Сохраняем количество…',
  packCount:'Упаковок',packPrice:'Цена упаковки',piecesToBuy:'Единиц к покупке',minimumPacks:'Минимум упаковок',
  unknownIdentity: 'Состояние и упаковка не указаны', new: 'Новое', used: 'Б/у', remanufactured: 'Восстановлено', piece: 'шт.', set: 'компл.', pack: 'Упаковка', variant: 'Вариант', termsChanged: 'Цена, наличие или состав предложения изменились. Сравните сохранённые и текущие условия перед обновлением корзины.', acceptChanges: 'Принять показанные условия', reviewTotal: 'Итого к согласованию', selectedMissing: 'Запись недоступна в выбранном кабинете. Вернитесь к списку.',
};
const en: Record<keyof typeof ru, string> = {
  loadMore: 'Load more', openRequest: 'Open request', quantityPending: 'All quantity edits will be saved before review.', quantityInvalid: 'Enter a whole quantity from 1 to 999.', priceInvalid: 'Enter a price such as 43 or 43.50, with no more than two decimal places.', quantitySaving: 'Saving quantities…',
  packCount:'Packs',packPrice:'Price per pack',piecesToBuy:'Units to purchase',minimumPacks:'Minimum packs',
  unknownIdentity: 'Condition and packaging are not specified', new: 'New', used: 'Used', remanufactured: 'Remanufactured', piece: 'piece', set: 'set', pack: 'Pack', variant: 'Variant', termsChanged: 'Price, availability or the offer specification changed. Compare saved and current terms before updating the cart.', acceptChanges: 'Accept the displayed terms', reviewTotal: 'Total for agreement', selectedMissing: 'This record is unavailable in the selected workspace. Return to the list.',
};
const ar: Record<keyof typeof ru, string> = {
  loadMore: 'عرض المزيد', openRequest: 'فتح الطلب', quantityPending: 'ستُحفظ كل تعديلات الكمية قبل المراجعة.', quantityInvalid: 'أدخل عددًا صحيحًا من 1 إلى 999.', priceInvalid: 'أدخل سعرًا مثل 43 أو 43٫50 بما لا يزيد عن منزلتين عشريتين.', quantitySaving: 'جارٍ حفظ الكميات…',
  packCount:'العبوات',packPrice:'سعر العبوة',piecesToBuy:'العدد للشراء',minimumPacks:'الحد الأدنى للعبوات',
  unknownIdentity: 'الحالة والتعبئة غير محددتين', new: 'جديد', used: 'مستعمل', remanufactured: 'مجدد', piece: 'قطعة', set: 'طقم', pack: 'التعبئة', variant: 'النسخة', termsChanged: 'تغير السعر أو التوفر أو مواصفات العرض. قارن الشروط المحفوظة والحالية قبل تحديث السلة.', acceptChanges: 'قبول الشروط المعروضة', reviewTotal: 'الإجمالي للاتفاق', selectedMissing: 'هذا السجل غير متاح في مساحة العمل المحددة. عُد إلى القائمة.',
};
export const tradingQualityCopy = (locale: Locale, key: keyof typeof ru) => ({ru,en,ar})[locale][key];
export function comparisonSnapshotText(locale: Locale, identity?: ComparisonIdentity | null): string {
  if (!identity) return tradingQualityCopy(locale, 'unknownIdentity');
  return `${tradingQualityCopy(locale, identity.condition)} · ${tradingQualityCopy(locale, 'pack')}: ${formatNumber(identity.packQuantity, locale)} × ${tradingQualityCopy(locale, identity.saleUnit)}${identity.variant ? ` · ${tradingQualityCopy(locale, 'variant')}: ${identity.variant}` : ''}`;
}
