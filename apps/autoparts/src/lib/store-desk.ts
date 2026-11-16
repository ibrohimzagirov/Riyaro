import type {Locale} from './i18n';
import {matchesPartSearch} from './search';
import {isDemoVinSearch} from './demo-vin-fixtures';
export type StoreSection='inventory'|'catalog'|'messages'|'partners'|'settings';
export function storeSection(view:string,tab:string):StoreSection|null {
 if(view==='store')return tab==='inventory'?'inventory':['today','work','issues'].includes(tab)?'messages':'settings';
 if(['seller','fitment','messages'].includes(view))return 'messages';
 if(['branches','organization'].includes(view))return 'settings';
 return view==='catalog'||view==='partners'?view:null;
}
const ru={inventory:'Мой склад',catalog:'Другие магазины',messages:'Сообщения',partners:'Сервисы-партнёры',settings:'Настройки',found:'Найдено',itemDetails:'Сведения о позиции',
 inventoryHint:'Найдите деталь для покупателя: артикул, бренд или название. Остатки относятся к выбранному филиалу.',
 inventorySearch:'Поиск по своему складу',placeholder:'Артикул, название или VIN',available:'Есть в наличии',clear:'Очистить поиск',
 vinUnavailable:'Для этого VIN подбор ещё не подключён. Найдите деталь по артикулу или названию. Это не означает, что детали нет на складе.',
 noMatches:'Совпадений в выбранном филиале нет',noMatchesHint:'Проверьте артикул, фильтр наличия или выберите другой филиал.',
 summary:'Обзор обращений',requests:'Обращения покупателей',issues:'Проблемы с заказами',products:'По товарам',orderChat:'Переписка по заказам',
 profile:'Профиль магазина',branches:'Филиалы и команда',organization:'Сведения об организации',connections:'Загрузка остатков',metrics:'Статистика',
 partnerOrders:'Заказы сервисов',partnerHint:'Партнёрские сервисы, их заказы и условия сотрудничества.',
 settingsHint:'Данные магазина, сотрудники и источники остатков.',searchHint:'Поиск предложений других магазинов. Для оформления личной покупки используйте свой личный кабинет.'};
const en:typeof ru={inventory:'My stock',catalog:'Other stores',messages:'Messages',partners:'Partner workshops',settings:'Settings',found:'Found',itemDetails:'Item details',
 inventoryHint:'Find a part for your customer by part number, brand or name. Stock belongs to the selected branch.',inventorySearch:'Search your stock',placeholder:'Part number, name or VIN',available:'In stock',clear:'Clear search',
 vinUnavailable:'VIN lookup is not connected for this vehicle yet. Search by part number or name. This does not mean the part is out of stock.',noMatches:'No matches in this branch',noMatchesHint:'Check the part number, stock filter or select another branch.',
 summary:'Inquiry overview',requests:'Customer requests',issues:'Order issues',products:'About parts',orderChat:'Order conversations',profile:'Store profile',branches:'Branches & team',organization:'Organization details',connections:'Stock import',metrics:'Statistics',partnerOrders:'Workshop orders',partnerHint:'Partner workshops, their orders and trading terms.',settingsHint:'Store details, staff and stock sources.',searchHint:'Find offers from other stores. Use your personal account to place a personal purchase.'};
const ar:typeof ru={inventory:'مخزوني',catalog:'متاجر أخرى',messages:'الرسائل',partners:'الورش الشريكة',settings:'الإعدادات',found:'النتائج',itemDetails:'تفاصيل الصنف',
 inventoryHint:'اعثر على القطعة للعميل برقمها أو علامتها أو اسمها. المخزون تابع للفرع المحدد.',inventorySearch:'البحث في مخزوني',placeholder:'رقم القطعة أو اسمها أو رقم الهيكل',available:'متوفر',clear:'مسح البحث',
 vinUnavailable:'البحث برقم الهيكل لهذه السيارة غير متصل بعد. ابحث برقم القطعة أو اسمها. هذا لا يعني أن القطعة غير متوفرة في المخزون.',noMatches:'لا توجد نتائج في الفرع المحدد',noMatchesHint:'تحقق من رقم القطعة أو تصفية التوفر أو اختر فرعًا آخر.',
 summary:'ملخص الاستفسارات',requests:'طلبات العملاء',issues:'مشكلات الطلبات',products:'حول القطع',orderChat:'محادثات الطلبات',profile:'ملف المتجر',branches:'الفروع والفريق',organization:'بيانات المنشأة',connections:'استيراد المخزون',metrics:'الإحصاءات',partnerOrders:'طلبات الورش',partnerHint:'الورش الشريكة وطلباتها وشروط التعاون.',settingsHint:'بيانات المتجر والموظفون ومصادر المخزون.',searchHint:'ابحث عن عروض المتاجر الأخرى. استخدم حسابك الشخصي لإجراء عملية شراء شخصية.'};
export const storeDeskCopy=(locale:Locale)=>({ru,en,ar})[locale];
type StockItem={id?:string;category?:string;partNumber:string;brand:string;name:Record<string,string>;stockStatus:string;quantity:number|null;stale:boolean;published:boolean};
export function searchStoreStock<T extends StockItem>(offers:T[],query:string,filter:'all'|'available'|'problems'='all'){
 const demo=isDemoVinSearch(query);
 const unsupportedVin=!demo&&/^[a-z0-9]{17}$/i.test(query.trim());
 const matches=unsupportedVin?[]:offers.filter(o=>matchesPartSearch(o,query)&&(filter==='all'||filter==='available'&&o.stockStatus==='in_stock'&&o.quantity!==0||filter==='problems'&&(o.stale||!o.published)));
 return {matches,status:unsupportedVin?'vin-unavailable':demo?'demo-vin':'parts'} as const;
}
