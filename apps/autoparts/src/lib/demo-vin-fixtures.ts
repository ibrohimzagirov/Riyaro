/** Owner-requested test dataset. These are invented parts, not decoded vehicle specifications. */
export const DEMO_SEARCH_VIN = 'LGWDCF192RJ619187';
export const DEMO_SEARCH_CONFIGURATION = 'demo-config-vin-619187';
export const demoVinOffers = [
  { id: 'fixture-vin-619187-oil-riyadh', partNumber: 'DEMO-619187-OIL', brand: 'NurTech Demo', category: 'filters',
    name: { ru: 'Тестовый масляный фильтр', en: 'Demo oil filter', ar: 'فلتر زيت تجريبي' }, price: '55.00', quantity: 8, storeIndex: 0, unit: 'piece' as const },
  { id: 'fixture-vin-619187-oil-jeddah', partNumber: 'DEMO-619187-OIL', brand: 'NurTech Demo', category: 'filters',
    name: { ru: 'Тестовый масляный фильтр', en: 'Demo oil filter', ar: 'فلتر زيت تجريبي' }, price: '59.00', quantity: 6, storeIndex: 1, unit: 'piece' as const },
  { id: 'fixture-vin-619187-air', partNumber: 'DEMO-619187-AIR', brand: 'NurTech Demo', category: 'filters',
    name: { ru: 'Тестовый воздушный фильтр', en: 'Demo air filter', ar: 'فلتر هواء تجريبي' }, price: '85.00', quantity: 5, storeIndex: 2, unit: 'piece' as const },
  { id: 'fixture-vin-619187-brakes', partNumber: 'DEMO-619187-BRAKES', brand: 'NurTech Demo', category: 'brakes',
    name: { ru: 'Тестовые тормозные колодки', en: 'Demo brake pads', ar: 'فحمات فرامل تجريبية' }, price: '210.00', quantity: 3, storeIndex: 0, unit: 'set' as const },
];
export function isDemoVinSearch(query: string): boolean { return query.trim().toUpperCase() === DEMO_SEARCH_VIN; }
export const demoVinSearchNotice = {
  ru: 'Тестовый подбор по VIN. Показаны учебные предложения; реальная совместимость не подтверждена.',
  en: 'Demo VIN search. These are sample offers; real vehicle compatibility is not confirmed.',
  ar: 'بحث تجريبي برقم الهيكل. هذه عروض تعليمية، ولم يُؤكد التوافق الحقيقي مع السيارة.',
};
