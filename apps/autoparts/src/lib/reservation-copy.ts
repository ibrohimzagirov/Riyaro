import type {Locale} from './i18n';
import type {FitmentRequest} from './vehicle-types';
export const reservationCopy=(locale:Locale)=>({
 ru:{confirm:'Подтвердить бронь',choose:'Выбрать деталь',active:'Бронь подтверждена',expired:'Срок брони истёк',cancelled:'Бронь снята',cancel:'Снять бронь',hint:'Бронь до 23:59 сегодня · время Саудии. Оплата в магазине.',until:'Бронь до',free:'Свободно на складе',missing:'Уточните количество в заявке перед бронированием.',stock:'Недостаточно подтверждённого остатка для брони. Обновите карточку или напишите покупателю.',pack:'Количество в заявке не соответствует упаковке. Уточните количество с покупателем.',pickup:'Бронь уже подтверждена. Получение и оплата — в магазине.'},
 en:{confirm:'Confirm reservation',choose:'Select a part',active:'Reservation confirmed',expired:'Reservation expired',cancelled:'Reservation cancelled',cancel:'Cancel reservation',hint:'Reserved until 23:59 today · Saudi time. Pay in store.',until:'Reserved until',free:'Available stock',missing:'Clarify the requested quantity before reserving.',stock:'Insufficient confirmed stock. Refresh the request or message the buyer.',pack:'The requested quantity does not match the pack. Clarify it with the buyer.',pickup:'Reservation confirmed. Collect and pay in store.'},
 ar:{confirm:'تأكيد الحجز',choose:'اختر القطعة',active:'تم تأكيد الحجز',expired:'انتهت مدة الحجز',cancelled:'تم إلغاء الحجز',cancel:'إلغاء الحجز',hint:'الحجز حتى 23:59 اليوم بتوقيت السعودية. الدفع في المتجر.',until:'محجوز حتى',free:'المخزون المتاح',missing:'يرجى توضيح الكمية المطلوبة قبل الحجز.',stock:'المخزون المؤكد غير كافٍ. حدّث الطلب أو راسل المشتري.',pack:'الكمية المطلوبة لا تطابق العبوة. استوضح الكمية من المشتري.',pickup:'الحجز مؤكد. الاستلام والدفع في المتجر.'}
}[locale]);
export function reservationLabel(hold:NonNullable<FitmentRequest['reservation']>,locale:Locale){
 const c=reservationCopy(locale);if(hold.status!=='active')return c[hold.status];
 // The stored expiry is the exclusive next-midnight boundary; display the last reservable minute.
 const until=new Intl.DateTimeFormat(locale==='ar'?'ar-SA':locale==='ru'?'ru-RU':'en-GB',{timeZone:'Asia/Riyadh',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(new Date(hold.expiresAt).getTime()-60000));
 return `${c.until} ${until}`;
}
export function reservationError(code:string,locale:Locale){const c=reservationCopy(locale);return ({RESERVATION_QUANTITY_REQUIRED:c.missing,RESERVATION_INSUFFICIENT_STOCK:c.stock,RESERVATION_PACK_QUANTITY:c.pack,RESERVATION_PICKUP_ONLY:c.pickup,RESERVATION_ACTIVE:c.active,RESERVATION_PART_REQUIRED:c.choose} as Record<string,string>)[code];}
