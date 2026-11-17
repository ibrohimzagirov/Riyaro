'use client';
import {privateDemoIdentity} from '@/lib/private-demo-copy';
import type {ReactNode} from 'react';
import {ArrowLeft,Check,MessageSquare,XCircle,RefreshCw} from 'lucide-react';
import type {Order} from './TradingWorkspace';
import type {Locale} from '@/lib/i18n';
import {translate} from '@/lib/i18n';
import {formatDate,formatNumber} from '@/lib/format';
import {orderReference} from '@/lib/order-reference';
import {orderSheetCopy} from '@/lib/order-sheet-copy';
import OrderIdentifier from './OrderIdentifier';

type Props={order:Order;locale:Locale;busy:boolean;terms:ReactNode;onBack:()=>void;onRefresh:()=>void;onMessage:()=>void;onAccept:()=>void;onUnavailable:()=>void;onEdit:()=>void};
export default function SellerOrderSheet({order,locale,busy,terms,onBack,onRefresh,onMessage,onAccept,onUnavailable,onEdit}:Props){
 const c=orderSheetCopy(locale),t=(key:string)=>translate(locale,key);
 const closed=order.status==='cancelled'||order.status==='rejected';
 const vin=order.vehicle?.vin||order.workshopContext?.vin;
 const vehicle=order.vehicle?.nickname||order.workshopContext?.description;
 const reason=order.history.filter(event=>['cancelled','rejected'].includes(event.action)).at(-1)?.reason;
 const back=<button className="text-button order-sheet-back" onClick={onBack}><ArrowLeft size={18} className="flip-rtl"/>{c.back}</button>;
 if(closed)return <div className="seller-order-page">{back}<article className="order-cancelled-sheet" aria-labelledby="cancelled-order-title"><XCircle size={48}/><p>{c.title} <bdi>{orderReference(order.id)}</bdi></p><h1 id="cancelled-order-title">{c.cancelled}</h1><p>{order.status==='cancelled'?c.cancelledBuyer:c.cancelledStore}</p>{reason&&<p dir="auto">{reason}</p>}</article></div>;
 return <div className="seller-order-page">{back}<article className="seller-order-sheet">
 <header className="order-sheet-heading"><div><p>{c.title} <bdi>{orderReference(order.id)}</bdi></p><h1>{c.details}</h1><time dateTime={order.createdAt}>{formatDate(order.createdAt,locale)}</time></div><div className="order-heading-actions"><span className="request-status">{t(order.status==='awaiting_customer'?'awaitingBuyer':order.status)}</span><button className="icon-button" aria-label={c.refresh} disabled={busy} onClick={onRefresh}><RefreshCw size={18}/></button></div></header>
 <dl className="order-sheet-facts"><div><dt>{c.buyer}</dt><dd>{privateDemoIdentity(order.buyerName,locale,order.id)}</dd></div><div><dt>{c.branch}</dt><dd>{order.branch?.name||order.storeName[locale]} · {t(order.branch?.city||order.city)}</dd></div><div><dt>{c.vehicle}</dt><dd>{vehicle||c.noVehicle}{order.vehicle?.details&&<small>{[order.vehicle.details.make,order.vehicle.details.model,order.vehicle.details.year,order.vehicle.details.engine].filter(Boolean).join(' · ')}</small>}{order.workshopContext?.plate&&<small><bdi>{order.workshopContext.plate}</bdi></small>}</dd></div><div><dt>VIN</dt><dd>{vin?<bdi>{vin}</bdi>:<span>{c.noVin}</span>}</dd></div></dl>
 <section className="order-sheet-items" aria-label={c.items}><h2>{c.items}</h2>{terms}<div className="order-stock-note">{order.quote.items.map(item=>{
  const absent=item.stockStatus==='out_of_stock'||item.availableQuantity===0;
  const tone=absent?'empty':item.stockStatus==='in_stock'?'available':'unknown';
  return <span key={item.lineId||item.offerId} className={`order-stock-badge order-stock-badge--${tone}`} aria-label={`${item.name[locale]||item.name.en}: ${t(absent?'out_of_stock':item.stockStatus)}`}><span aria-hidden="true" className="order-stock-dot"/>{t(absent?'out_of_stock':item.stockStatus)} · <b>{absent?formatNumber(0,locale):item.availableQuantity==null?t('unknownAmount'):formatNumber(item.availableQuantity,locale)}</b></span>;
 })}</div></section>
 <div className="order-pickup"><p>{c.payment}</p><p>{c.pickup}</p>{order.branch?.address&&<p>{order.branch.address}{order.branch.hours&&<> · {order.branch.hours}</>}</p>}</div>
 {order.status==='awaiting_customer'&&<p className="order-waiting" role="status">{c.waiting}</p>}
 <div className="order-controls"><div className="order-sheet-actions">
  <button className="primary-button" disabled={busy||order.status!=='submitted'} onClick={onAccept}><Check size={18}/>{order.status==='confirmed'?c.accepted:c.accept}</button>
  <button className="secondary-button" disabled={busy||order.canSellerCancel===false} onClick={onUnavailable}>{c.cancel}</button>
  <button className="secondary-button" onClick={onMessage} disabled={busy}><MessageSquare size={18}/>{c.message}</button>
 </div></div>
 <details className="order-sheet-history"><summary>{c.history}</summary>{['submitted','awaiting_customer'].includes(order.status)&&<button className="text-button order-edit-terms" disabled={busy} onClick={onEdit}>{c.edit}</button>}<OrderIdentifier id={order.id} locale={locale}/><ol>{order.history.map(event=><li key={event.id}><strong>{t(({submitted:'requestCreated',quoted:'termsProposed',confirmed:'termsConfirmed',accepted:'termsAccepted',rejected:'requestRejected',cancelled:'requestCancelled'} as Record<string,string>)[event.action]??event.action)}</strong><time dateTime={event.createdAt}>{formatDate(event.createdAt,locale)}</time>{event.reason&&<p dir="auto">{event.reason}</p>}</li>)}</ol></details>
 </article></div>;
}
