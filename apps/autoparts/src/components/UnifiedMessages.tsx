"use client";
import {orderReference} from '@/lib/order-reference';
import {useCallback,useEffect,useRef,useState} from 'react';
import {MessageSquare,Package,RefreshCw} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import type {ProductConversation} from '@/lib/product-message-types';
import {productMessageCopy,productMessageError} from '@/lib/product-message-copy';
import {unifiedConversations,mergeInboxRows,type OrderConversation} from '@/lib/unified-messages';
import {formatDate,formatNumber} from '@/lib/format';
import {api,ApiError} from './client-api';
import {ProductThreadPanel,type ProductDrafts} from './ProductMessages';
import {ConversationPanel,type MessageTarget,type MessageDraftStore} from './MessagesWorkspace';
import type {TradingUser} from './TradingWorkspace';
import type {RefObject} from 'react';

type ProductPage={threads:ProductConversation[];nextBefore:string|null};
type OrderPage={threads:OrderConversation[];nextCursor:string|null};
type Props={locale:Locale;context:'buyer'|'seller';user:TradingUser;accountKey:string;target:string|null;orderTarget:MessageTarget|null;onProduct:(id:string|null)=>void;onOrder:(target:MessageTarget|null)=>void;drafts:ProductDrafts;orderDrafts:RefObject<MessageDraftStore>;onBusy:(busy:boolean)=>void;canReply:boolean};
export default function UnifiedMessages({locale,context,user,accountKey,target,orderTarget,onProduct,onOrder,drafts,orderDrafts,onBusy,canReply}:Props){
 const c=productMessageCopy(locale),[products,setProducts]=useState<ProductPage|null>(null),[orders,setOrders]=useState<OrderPage|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const controller=useRef<AbortController|null>(null),pending=useRef(false),pages=useRef({products,orders});pages.current={products,orders};
 const refresh=useCallback(async(more=false,quiet=false)=>{
  if(pending.current)return;pending.current=true;setLoading(true);
  const request=new AbortController();controller.current=request;
  const current=pages.current;
  const productPath='product-conversations'+(more&&current.products?.nextBefore?'?before='+encodeURIComponent(current.products.nextBefore):'');
  const orderPath='inbox?context='+context+'&limit=30'+(more&&current.orders?.nextCursor?'&cursor='+encodeURIComponent(current.orders.nextCursor):'');
  const results=await Promise.allSettled([
   more&&!current.products?.nextBefore?Promise.resolve(null):api<ProductPage>(productPath,'GET',undefined,{signal:request.signal}),
   more&&!current.orders?.nextCursor?Promise.resolve(null):api<OrderPage>(orderPath,'GET',undefined,{signal:request.signal})
  ]);
  if(request.signal.aborted)return;
  const [p,o]=results;
  if(p.status==='fulfilled'&&p.value){const value=p.value;setProducts(old=>({threads:(more||quiet)&&old?mergeInboxRows(old.threads,value.threads,r=>r.id):value.threads,nextBefore:quiet&&old?old.nextBefore:value.nextBefore}));}
  if(o.status==='fulfilled'&&o.value){const value=o.value;setOrders(old=>({threads:(more||quiet)&&old?mergeInboxRows(old.threads,value.threads,r=>r.context+':'+r.orderId):value.threads,nextCursor:quiet&&old?old.nextCursor:value.nextCursor}));}
  const failed=results.filter(r=>r.status==='rejected');
  setError(failed.length===2?productMessageError(locale,failed[0].reason instanceof ApiError?failed[0].reason.code:'CONNECTION'):failed.length?c.partial:'');
  pending.current=false;setLoading(false);
 },[context,locale,c.partial]);
 useEffect(()=>{void refresh();const timer=setInterval(()=>{if(document.visibilityState==='visible')void refresh(false,true);},15000);return()=>{controller.current?.abort();pending.current=false;clearInterval(timer);};},[refresh]);
 const rows=unifiedConversations(products?.threads??[],orders?.threads??[]),selected=Boolean(target||orderTarget);
 const updated=useCallback(()=>{void refresh();},[refresh]);
 return <section className="content-width product-chat-section unified-messages" aria-label={c.products}>
 <div className={'product-chat-layout '+(selected?'has-thread':'')}>
 <aside className="product-chat-inbox" aria-label={c.products}><header className="chat-inbox-heading"><h1>{c.products}</h1><button className="icon-button" aria-label={c.retry} disabled={loading} onClick={()=>void refresh()}><RefreshCw size={19}/></button></header>{error&&<p role="alert">{error}</p>}<div className="unified-inbox-list">
 {loading&&!products&&!orders&&<p role="status">{c.loading}</p>}
 {!loading&&!error&&!rows.length&&<p>{context==='seller'?c.emptySeller:c.empty}</p>}
 {rows.map(item=>{const product=item.kind==='product'?item.row:null;const order=item.kind==='order'?item.row:null;const name=context==='seller'?item.row.buyerName:product?product.snapshot.storeName[locale]:order!.storeName[locale];const active=product?target===product.id:orderTarget?.orderId===order!.orderId&&orderTarget.context===order!.context;return <button className="unified-inbox-row" key={item.key} aria-current={active?'true':undefined} onClick={()=>product?onProduct(product.id):onOrder({orderId:order!.orderId,context:order!.context})}>
 <span className="unified-inbox-thumbnail">{product?.snapshot.photos?.[0]?<img src={product.snapshot.photos[0]} alt="" width={48} height={48}/>:product?<Package size={23}/>:<MessageSquare size={23}/>}</span>
 <span className="unified-inbox-copy"><strong>{name}</strong><span>{product?product.snapshot.name[locale]:c.order+' · '+orderReference(order!.orderId)}</span><small className="product-chat-preview" dir="auto">{product?product.latest?.text:order!.latestMessage.text}</small></span>
 <span className="unified-inbox-meta"><time dateTime={item.time}>{formatDate(item.time,locale)}</time>{!!item.row.unreadCount&&<b aria-label={c.unread}>{formatNumber(item.row.unreadCount,locale)}</b>}</span>
 </button>;})}
 {(products?.nextBefore||orders?.nextCursor)&&<button disabled={loading} onClick={()=>void refresh(true)}>{c.more}</button>}
 </div></aside>
 {target?<ProductThreadPanel key={target} id={target} locale={locale} context={context} drafts={drafts} onBack={()=>onProduct(null)} onBusy={onBusy} canReply={canReply} onRead={updated}/>:orderTarget?<ConversationPanel key={orderTarget.context+':'+orderTarget.orderId} locale={locale} user={user} draftAccountId={accountKey} target={orderTarget} drafts={orderDrafts} onBack={()=>onOrder(null)} onRead={updated} onChanged={updated} onBusy={onBusy}/>:<div className="product-chat-select"><MessageSquare size={32}/><p>{c.select}</p></div>}
 </div></section>;
}
