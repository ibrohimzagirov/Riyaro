import {Package,ArrowUpRight} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import type {ProductSnapshot} from '@/lib/product-message-types';
import {productMessageCopy} from '@/lib/product-message-copy';
import {formatMoney,formatNumber} from '@/lib/format';
export function ProductCard({snapshot:s,locale,onOpen}:{snapshot:ProductSnapshot;locale:Locale;onOpen?:()=>void}){
 const c=productMessageCopy(locale);
 const CardAction=onOpen?'button':'div';
 return <article className="product-chat-card product-chat-attachment">
  <small>{c.snapshot}</small>
  <CardAction className="product-chat-attachment-link" onClick={onOpen} aria-label={onOpen?c.details+": "+(s.name[locale]||s.name.en):undefined}>
   <span className="product-chat-thumbnail">{s.photos?.[0]?<img src={s.photos[0]} alt="" width={64} height={64}/>:<Package size={28} aria-hidden="true"/>}</span>
   <span className="product-chat-attachment-copy"><strong>{s.name[locale]||s.name.en}</strong><bdi>{s.brand} · {s.partNumber}</bdi><span>{s.price===null?c.askPrice:<bdi>{formatMoney(s.price,locale)} {s.currency}</bdi>}</span></span>
   <ArrowUpRight size={18} aria-hidden="true" className="flip-rtl"/>
  </CardAction>
  <small>{s.storeName[locale]||s.storeName.en} · {s.branch?.name}</small>
  <details><summary>{c.details}</summary><dl><div><dt>{c.quantity}</dt><dd>{formatNumber(s.quantity,locale)}</dd></div><div><dt>{c.car}</dt><dd>{s.vehicle?<>{s.vehicle.nickname} · <bdi>•••• {s.vehicle.vinLast4}</bdi></>:c.noCar}</dd></div></dl><small>{c.caution}</small></details>
 </article>;
}
