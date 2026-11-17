import type {Locale} from './i18n';
export const PRIVATE_DEMO_PREFIX='private-demo-v1-';
type Texts=Record<Locale,string>;
export const privateDemoPeople:Texts[]=[
 {en:'Demo buyer',ru:'Частный покупатель · демо',ar:'مشتري فرد · تجريبي'},
 {en:'Ahmad · demo',ru:'Ахмад · демо',ar:'أحمد · تجريبي'},
 {en:'Sara · demo',ru:'Сара · демо',ar:'سارة · تجريبي'},
 {en:'Omar · demo',ru:'Омар · демо',ar:'عمر · تجريبي'},
 {en:'Noura · demo',ru:'Нура · демо',ar:'نورة · تجريبي'},
 {en:'Khalid · demo',ru:'Халид · демо',ar:'خالد · تجريبي'},
 {en:'Faisal · demo',ru:'Фейсал · демо',ar:'فيصل · تجريبي'},
 {en:'Mariam · demo',ru:'Марьям · демо',ar:'مريم · تجريبي'},
 {en:'Yousef · demo',ru:'Юсуф · демо',ar:'يوسف · تجريبي'},
];
export const privateDemoMessages:Record<string,Texts>={
 ask:{en:'Assalamu alaikum! Is this part available for my car? The VIN is in the order. I would like to collect it myself.',ru:'Ассаляму алейкум! Есть эта деталь для моей машины? VIN указан в заказе. Хочу забрать сам.',ar:'السلام عليكم! هل هذه القطعة متوفرة لسيارتي؟ رقم الهيكل موجود في الطلب. أريد استلامها بنفسي.'},
 quantity:{en:'Please check the quantity in my order. Can I collect all the parts at this branch?',ru:'Проверьте, пожалуйста, количество в заказе. Можно забрать все детали в этом филиале?',ar:'يرجى التحقق من الكمية في طلبي. هل يمكنني استلام جميع القطع من هذا الفرع؟'},
 ready:{en:'Wa alaikum assalam! The part is available. Collect it at the branch shown in your order and pay in store.',ru:'Ва алейкум ассалям! Деталь есть. Забрать можно в филиале, указанном в заказе. Оплата в магазине.',ar:'وعليكم السلام! القطعة متوفرة. الاستلام من الفرع الموضح في الطلب والدفع في المتجر.'},
 unavailable:{en:'Unfortunately, this part is unavailable. We have declined the order.',ru:'К сожалению, этой детали нет в наличии. Мы отклонили заказ.',ar:'للأسف هذه القطعة غير متوفرة. تم رفض الطلب.'},
 cancelled:{en:'My plans have changed. I have cancelled this order.',ru:'Планы изменились. Я отменил этот заказ.',ar:'تغيرت خططي. ألغيت هذا الطلب.'},
 collected:{en:'Thank you! I collected the parts. I have saved your store for my next purchase.',ru:'Спасибо! Детали забрал. Сохранил ваш магазин для следующей покупки.',ar:'شكرًا! استلمت القطع وحفظت متجركم للشراء مرة أخرى.'},
};
const seller:Texts={en:'Demo store owner',ru:'Продавец · демо',ar:'البائع · تجريبي'};
/** Translate only known synthetic identity snapshots, never arbitrary customer messages. */
export function privateDemoIdentity(value:string,locale:Locale,entityId:string):string{
 if(!entityId.startsWith(PRIVATE_DEMO_PREFIX))return value;
 return [...privateDemoPeople,seller].find(row=>row.en===value)?.[locale]??value;
}
/** The seeder marks messages by an exact server-owned idempotency key. Edited text stays original. */
export function privateDemoMessageCopy(orderId:string,key:unknown,text:string):Texts|undefined{
 if(!orderId.startsWith(PRIVATE_DEMO_PREFIX)||typeof key!=='string')return undefined;
 const entry=Object.entries(privateDemoMessages).find(([name,row])=>key===`${orderId}-seed-${name}`&&row.en===text);
 return entry?.[1];
}
