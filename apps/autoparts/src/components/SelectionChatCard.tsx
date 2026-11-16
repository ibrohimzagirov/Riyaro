import {ArrowUpRight,Package} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import {translate} from '@/lib/i18n';
import {formatMoney,formatNumber} from '@/lib/format';
import type {FitmentRequest} from '@/lib/vehicle-types';
import {reservationLabel} from '@/lib/reservation-copy';
export const selectionCardCopy=(locale:Locale)=>({
 ru:{request:'Заявка',open:'Открыть заявку',quantity:'шт.',price:'за шт.',pack:'за упаковку',unknown:'Количество не указано',onRequest:'Цена по запросу'},
 en:{request:'Request',open:'Open request',quantity:'pcs',price:'per piece',pack:'per pack',unknown:'Quantity not specified',onRequest:'Price on request'},
 ar:{request:'الطلب',open:'فتح الطلب',quantity:'قطعة',price:'للقطعة',pack:'للعبوة',unknown:'الكمية غير محددة',onRequest:'السعر عند الطلب'}
}[locale]);
/** Compact, live projection of the same request; navigation never creates a new conversation. */
export default function SelectionChatCard({request,locale,onOpen,disabled=false}:{request:FitmentRequest;locale:Locale;onOpen:(id:string)=>void;disabled?:boolean}){
 const c=selectionCardCopy(locale);const part=[...request.history].reverse().find(event=>event.offer)?.offer;
 const title=request.query||translate(locale,request.category??'')||c.request;
 return <button type="button" className="selection-chat-card" onClick={()=>onOpen(request.id)} disabled={disabled} aria-label={`${c.open}: ${title}`}>
  <span className="selection-chat-card-icon" aria-hidden="true"><Package size={26}/></span>
  <span className="selection-chat-card-copy"><span className="selection-chat-card-caption">{c.request}<ArrowUpRight size={15} aria-hidden="true"/></span><strong dir="auto">{title}</strong>
   <span className="selection-chat-card-meta"><span>{request.requestedQuantity==null?c.unknown:`${formatNumber(request.requestedQuantity,locale)} ${c.quantity}`}</span>{part&&<span>{part.price===null?c.onRequest:<><bdi>{formatMoney(part.price,locale)} {part.currency}</bdi> {part.salePackQuantity&&part.salePackQuantity>1?c.pack:c.price}</>}</span>}</span>
   {request.branch&&<span className="selection-chat-card-branch" dir="auto">{request.branch.name}</span>}
   {request.reservation&&<span className="selection-chat-card-status">{reservationLabel(request.reservation,locale)}</span>}
  </span>
 </button>;
}
