import type {Locale} from './i18n';
export function navigationBadgeLabel(locale:Locale,kind:'orders'|'messages',count:number){
 const label={ru:{orders:'Ожидают подтверждения или отмены',messages:'Непрочитанные сообщения'},en:{orders:'Awaiting confirmation or cancellation',messages:'Unread messages'},ar:{orders:'بانتظار التأكيد أو الإلغاء',messages:'رسائل غير مقروءة'}}[locale][kind];
 return `${label}: ${new Intl.NumberFormat(locale).format(count)}`;
}
