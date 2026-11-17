'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft,Check,MessageSquare,PackageCheck,XCircle,RefreshCw} from 'lucide-react';
import type {Order} from './TradingWorkspace';
import type {Locale} from '@/lib/i18n';
import {translate} from '@/lib/i18n';
import {formatDate} from '@/lib/format';
import {orderReference} from '@/lib/order-reference';
import {orderSheetCopy} from '@/lib/order-sheet-copy';
import type {Fulfillment} from '@/lib/seller-types';
import {sellerError} from '@/lib/seller-copy';
import {api,ApiError} from './client-api';
import OrderIdentifier from './OrderIdentifier';

function OrderPreparation({orderId,locale}:{orderId:string;locale:Locale}){
 const c=orderSheetCopy(locale),[progress,setProgress]=useState<Fulfillment|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const active=useRef(true),pending=useRef(false);
 const load=async()=>{setError('');try{const result=await api<{fulfillment:Fulfillment}>(`seller/orders/${encodeURIComponent(orderId)}/fulfillment`);if(active.current)setProgress(result.fulfillment);}catch(e){if(active.current)setError(e instanceof ApiError?e.code:'connectionError');}};
 useEffect(()=>{active.current=true;void load();return()=>{active.current=false;};},[orderId]);
 const next=progress?({awaiting_preparation:'preparing',preparing:'ready',ready:'completed',completed:null} as const)[progress.status]:null;
 const advance=async()=>{if(!progress||!next||pending.current)return;pending.current=true;setBusy(true);setError('');try{const result=await api<{fulfillment:Fulfillment}>(`seller/orders/${encodeURIComponent(orderId)}/fulfillment`,'POST',{expectedVersion:progress.version,status:next});if(active.current)setProgress(result.fulfillment);}catch(e){if(active.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{pending.current=false;if(active.current)setBusy(false);}};
 return <div className="order-preparation">{progress?<><strong><PackageCheck size={18}/>{({awaiting_preparation:c.accepted,preparing:c.preparing,ready:c.ready,completed:c.completed})[progress.status]}</strong>{next&&<button className="primary-button" disabled={busy||Boolean(error)} onClick={()=>void advance()}>{next==='preparing'?c.prepare:next==='ready'?c.ready:c.complete}</button>}</>:!error&&<p role="status">{c.loadProgress}</p>}{error&&<p role="alert">{sellerError(locale,error)} <button className="text-button" disabled={busy} onClick={()=>void load()}>{c.refresh}</button></p>}</div>;
}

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
 <dl className="order-sheet-facts"><div><dt>{c.buyer}</dt><dd>{order.buyerName}</dd></div><div><dt>{c.branch}</dt><dd>{order.branch?.name||order.storeName[locale]} · {t(order.branch?.city||order.city)}</dd></div><div><dt>{c.vehicle}</dt><dd>{vehicle||c.noVehicle}{order.vehicle?.details&&<small>{[order.vehicle.details.make,order.vehicle.details.model,order.vehicle.details.year,order.vehicle.details.engine].filter(Boolean).join(' · ')}</small>}{order.workshopContext?.plate&&<small><bdi>{order.workshopContext.plate}</bdi></small>}</dd></div><div><dt>VIN</dt><dd>{vin?<bdi>{vin}</bdi>:<span>{c.noVin}</span>}</dd></div></dl>
 <section className="order-sheet-items" aria-label={c.items}><h2>{c.items}</h2>{terms}<details className="order-stock-note"><summary>{c.stock}</summary>{order.quote.items.map(item=><p key={item.lineId||item.offerId}><bdi>{item.partNumber}</bdi> · {t(item.stockStatus)}{item.checkedAt&&<> · {formatDate(item.checkedAt,locale)}</>}</p>)}</details></section>
 <div className="order-pickup"><p>{c.payment}</p><p>{c.pickup}</p>{order.branch?.address&&<p>{order.branch.address}{order.branch.hours&&<> · {order.branch.hours}</>}</p>}</div>
 {order.status==='awaiting_customer'&&<p className="order-waiting" role="status">{c.waiting}</p>}
 <div className="order-controls"><div className="order-sheet-actions">{order.status==='submitted'&&<button className="primary-button" disabled={busy} onClick={onAccept}><Check size={18}/>{c.accept}</button>}<button className="secondary-button" onClick={onMessage} disabled={busy}><MessageSquare size={18}/>{c.message}</button>{['submitted','awaiting_customer'].includes(order.status)&&<button className="danger-button" disabled={busy} onClick={onUnavailable}>{c.unavailable}</button>}</div>
 {['submitted','awaiting_customer'].includes(order.status)&&<button className="text-button order-edit-terms" disabled={busy} onClick={onEdit}>{c.edit}</button>}
 {order.status==='confirmed'&&<OrderPreparation key={order.id} orderId={order.id} locale={locale}/>}</div>
 <details className="order-sheet-history"><summary>{c.history}</summary><OrderIdentifier id={order.id} locale={locale}/><ol>{order.history.map(event=><li key={event.id}><strong>{t(({submitted:'requestCreated',quoted:'termsProposed',confirmed:'termsConfirmed',accepted:'termsAccepted',rejected:'requestRejected',cancelled:'requestCancelled'} as Record<string,string>)[event.action]??event.action)}</strong><time dateTime={event.createdAt}>{formatDate(event.createdAt,locale)}</time>{event.reason&&<p dir="auto">{event.reason}</p>}</li>)}</ol></details>
 </article></div>;
}
