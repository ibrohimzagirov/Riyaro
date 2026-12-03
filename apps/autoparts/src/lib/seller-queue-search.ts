import type {SellerQueueItem} from './seller-types';
import type {Locale} from './i18n';
import {normalizeSearch} from './i18n';
import {orderReference} from './order-reference';
import {privateDemoIdentity} from './private-demo-copy';
export type QueueFocus='all'|'answer'|'pending';
export const queueSearchCopy={
 ru:{search:'Поиск по заказам',placeholder:'Деталь, покупатель или номер',show:'Показать',all:'Все заказы',answer:'Нужен ответ магазина',pending:'Ожидают подтверждения или отмены',empty:'Нет подходящих заказов',clear:'Сбросить поиск'},
 en:{search:'Search orders',placeholder:'Part, customer or reference',show:'Show',all:'All orders',answer:'Store reply needed',pending:'Awaiting confirmation or cancellation',empty:'No matching orders',clear:'Clear search'},
 ar:{search:'البحث في الطلبات',placeholder:'القطعة أو العميل أو رقم الطلب',show:'عرض',all:'كل الطلبات',answer:'تحتاج رد المتجر',pending:'بانتظار التأكيد أو الإلغاء',empty:'لا توجد طلبات مطابقة',clear:'مسح البحث'},
};
export function pendingDecision(row:SellerQueueItem){return row.kind==='order'?['submitted','awaiting_customer'].includes(row.status):!row.linkedOrderId&&['submitted','need_info'].includes(row.status);}
/** Filter only the server-authorized branch queue; no additional store data is requested. */
export function searchSellerQueue(rows:SellerQueueItem[],query:string,focus:QueueFocus,locale:Locale){
 const words=normalizeSearch(query).split(/\s+/).filter(Boolean);
 return rows.filter(row=>{
  if(focus==='answer'&&!row.needsResponse)return false;
  if(focus==='pending'&&!pendingDecision(row))return false;
  const text=normalizeSearch([row.id,orderReference(row.id),row.linkedOrderId??'',row.buyerName,privateDemoIdentity(row.buyerName,locale,row.id),row.query??'',row.vehicleLabel??'',row.preview?.partNumber??'',row.preview?.brand??'',...Object.values(row.preview?.name??{})].join(' '));
  return words.every(word=>text.includes(word));
 });
}
