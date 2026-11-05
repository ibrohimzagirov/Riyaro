import type { Locale } from './i18n';
const copy = {
  en: {
conditionUsed:"Used",conditionReman:"Remanufactured",pack:"Packaging",salePiece:"piece",saleSet:"set",
    searchResults:'Compare store offers', categoryFilters:'Filters & fluids', searchFilters:'Search filters', showFilters:'Show search filters', hideFilters:'Hide search filters',
    priceUnit:'Price per sale unit', perPiece:'1 piece', perSet:'1 set', conditionNew:'New', unknownSpec:'Condition and packaging: confirm with the store',
    fulfillment:'Collection / delivery', toConfirm:'To be confirmed', deliveryUnknown:'Delivery fee: to be confirmed',
    sortNote:'Price sorting compares the part price. Delivery fees are not included.',
    freshness:'Data checked', exactTime:'Riyadh time', details:'Offer details',
  },
  ar: {
conditionUsed:"مستعمل",conditionReman:"مجدّد",pack:"التعبئة",salePiece:"قطعة",saleSet:"طقم",
    searchResults:'قارن عروض المتاجر', categoryFilters:'فلاتر وزيوت', searchFilters:'خيارات البحث', showFilters:'إظهار خيارات البحث', hideFilters:'إخفاء خيارات البحث',
    priceUnit:'السعر لوحدة البيع', perPiece:'قطعة واحدة', perSet:'طقم واحد', conditionNew:'جديد', unknownSpec:'الحالة والتعبئة: تأكد من المتجر',
    fulfillment:'الاستلام والتوصيل', toConfirm:'يُحدد مع المتجر', deliveryUnknown:'رسوم التوصيل: تُحدد مع المتجر',
    sortNote:'ترتيب السعر يقارن سعر القطعة فقط، ولا يشمل رسوم التوصيل.',
    freshness:'التحقق من البيانات', exactTime:'بتوقيت الرياض', details:'تفاصيل العرض',
  },
  ru: {
conditionUsed:"Б/у",conditionReman:"Восстановленное",pack:"Упаковка",salePiece:"шт.",saleSet:"комплект",
    searchResults:'Сравните предложения магазинов', categoryFilters:'Фильтры и масла', searchFilters:'Параметры поиска', showFilters:'Показать параметры', hideFilters:'Скрыть параметры',
    priceUnit:'Цена за единицу продажи', perPiece:'1 шт.', perSet:'1 комплект', conditionNew:'Новое', unknownSpec:'Состояние и упаковку уточните у магазина',
    fulfillment:'Получение', toConfirm:'Уточняется в магазине', deliveryUnknown:'Стоимость доставки уточняется',
    sortNote:'Сортировка сравнивает цену детали без стоимости доставки.',
    freshness:'Проверка данных', exactTime:'Время Эр-Рияда', details:'Подробнее о предложении',
  },
} as const;
export function designCopy(locale: Locale, key: keyof typeof copy.en): string {return copy[locale][key];}
