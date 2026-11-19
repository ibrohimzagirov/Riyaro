'use client';
import {ProductCard} from './ProductCard';
import ConversationProduct from './ConversationProduct';
import {orderProductCards} from '@/lib/order-product-card';
import type {Order} from './TradingWorkspace';
import './product-messages.css';
import {privateDemoIdentity} from '@/lib/private-demo-copy';
import {orderReference} from '@/lib/order-reference';

import type {VehicleSnapshot} from '@/lib/vehicle-types';
import VehicleSnapshotCard from './VehicleSnapshotCard';
import { useCallback, useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, FileText, Inbox, MessageSquare, RefreshCw, Send, Store, UserRound } from 'lucide-react';
import { translate, type Locale } from '@/lib/i18n';
import { formatDate, formatNumber } from '@/lib/format';
import { api, ApiError } from './client-api';
import type { TradingUser } from './TradingWorkspace';

export type MessageContext = 'buyer'|'seller';
export type MessageTarget = { orderId:string; context:MessageContext };
type Attempt = { key:string; text:string };
type Draft = { text:string; status:'editing'|'sending'|'saved'|'error'; attempt?:Attempt; error?:string; uncertain?:boolean };
export type MessageDraftStore = { accountId:string; entries:Record<string,Draft> };
type Localized = {ar:string;en:string;ru:string};
type Message = {id:string;orderId:string;text:string;demoText?:Localized;senderId:string;senderName:string;senderRole:'buyer'|'owner'|'staff';senderContext:MessageContext;createdAt:string};
type ThreadRow = {threadId:string;orderId:string;context:MessageContext;storeName:Localized;city:string;buyerName:string;orderStatus:string;latestMessage:Message;unreadCount:number};
type InboxPage = {threads:ThreadRow[];nextCursor:string|null};
type ThreadPage = {thread:null|{id:string;orderId:string;context:MessageContext};messages:Message[];nextBefore:string|null;nextAfter:string|null;latestMessageId:string|null;readUpTo:string|null};
type OrderSummary = Order;
type Props = {initialContext?:MessageContext;locale:Locale;user:TradingUser|null;target:MessageTarget|null;onSelect:(target:MessageTarget|null)=>void;drafts:RefObject<MessageDraftStore>;onChooseAccount:()=>void;onOrders:(context:MessageContext)=>void;onBusy:(busy:boolean)=>void};
const emptyDraft=():Draft=>({text:'',status:'editing'});
const pageVisible=()=>document.visibilityState!=='hidden';
const isAbort=(e:unknown)=>e instanceof Error&&e.name==='AbortError';
const newer=(a:string,b:string)=>BigInt(a)>BigInt(b);
function combineMessages(previous:Message[],incoming:Message[]):Message[]{const map=new Map(previous.map(m=>[m.id,m]));for(const message of incoming)map.set(message.id,message);return [...map.values()].sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:BigInt(a.id)>BigInt(b.id)?1:0);}


export default function MessagesWorkspace({locale,user,target,onSelect,drafts,onChooseAccount,onOrders,onBusy,initialContext}:Props){
  const t=(key:string)=>translate(locale,key);
  const canUse=Boolean(user&&user.role!=='operator');
  const hasStore=Boolean(user&&(user.role==='owner'||user.role==='staff'));
  const [filter,setFilter]=useState<'all'|MessageContext>(initialContext??'all');
  const [rows,setRows]=useState<ThreadRow[]>([]);
  const [cursors,setCursors]=useState<Partial<Record<MessageContext,string|null>>>({});
  const [loading,setLoading]=useState(true);
  const [paging,setPaging]=useState(false);
  const [error,setError]=useState('');
  const controllers=useRef(new Set<AbortController>());
  const live=useRef(true);
  const inboxRequest=useRef<AbortController|null>(null);
  const contexts:MessageContext[]=initialContext?[initialContext]:hasStore?['buyer','seller']:['buyer'];
  const loadInbox=useCallback(async(quiet=false)=>{
    if(!canUse||document.visibilityState==='hidden'||(inboxRequest.current&&!inboxRequest.current.signal.aborted))return;
    const controller=new AbortController();inboxRequest.current=controller;controllers.current.add(controller);
    if(!quiet)setLoading(true);setError('');
    try{const result=await Promise.all((initialContext?[initialContext]:hasStore?['buyer','seller']:['buyer']).map(async context=>({context:context as MessageContext,page:await api<InboxPage>(`inbox?context=${context}&limit=30`,'GET',undefined,{signal:controller.signal})})));
      if(!live.current||controller.signal.aborted)return;
      setRows(previous=>{const next=new Map(previous.map(row=>[`${row.context}:${row.orderId}`,row]));for(const {page} of result)for(const row of page.threads)next.set(`${row.context}:${row.orderId}`,row);return [...next.values()];});
      setCursors(previous=>{const next={...previous};for(const {context,page} of result)if(!quiet||previous[context]===undefined)next[context]=page.nextCursor;return next;});
    }catch(e){if(live.current&&!controller.signal.aborted&&!isAbort(e))setError(e instanceof ApiError?e.code:'connectionError');}
    finally{controllers.current.delete(controller);if(inboxRequest.current===controller){inboxRequest.current=null;if(live.current&&!controller.signal.aborted)setLoading(false);}}
  },[canUse,hasStore,initialContext]);
  useEffect(()=>{live.current=true;void loadInbox();const interval=setInterval(()=>void loadInbox(true),15000);const visibility=()=>{if(document.visibilityState==='hidden')controllers.current.forEach(c=>c.abort());else void loadInbox(true);};document.addEventListener('visibilitychange',visibility);return()=>{live.current=false;clearInterval(interval);document.removeEventListener('visibilitychange',visibility);controllers.current.forEach(c=>c.abort());};},[loadInbox]);
  const loadMore=async()=>{if(paging)return;setPaging(true);setError('');const controller=new AbortController();controllers.current.add(controller);try{for(const context of contexts){if(filter!=='all'&&filter!==context)continue;const cursor=cursors[context];if(!cursor)continue;const page=await api<InboxPage>(`inbox?context=${context}&limit=30&cursor=${encodeURIComponent(cursor)}`,'GET',undefined,{signal:controller.signal});if(!live.current||controller.signal.aborted)return;setRows(prior=>{const map=new Map(prior.map(row=>[`${row.context}:${row.orderId}`,row]));for(const row of page.threads){const key=`${row.context}:${row.orderId}`;const current=map.get(key);if(!current||newer(row.latestMessage.id,current.latestMessage.id))map.set(key,row);}return [...map.values()];});setCursors(prior=>({...prior,[context]:page.nextCursor}));}}catch(e){if(live.current&&!controller.signal.aborted)setError(e instanceof ApiError?e.code:'connectionError');}finally{controllers.current.delete(controller);if(live.current)setPaging(false);}};
  const readChanged=useCallback((orderId:string,context:MessageContext,unreadCount:number)=>setRows(prior=>prior.map(row=>row.orderId===orderId&&row.context===context?{...row,unreadCount}:row)),[]);
  const threadChanged=useCallback(()=>{void loadInbox(true);},[loadInbox]);
  const visible=rows.filter(row=>filter==='all'||row.context===filter).sort((a,b)=>newer(a.latestMessage.id,b.latestMessage.id)?-1:newer(b.latestMessage.id,a.latestMessage.id)?1:a.context.localeCompare(b.context));
  const more=contexts.some(context=>(filter==='all'||filter===context)&&cursors[context]);
  if(!canUse)return <section className="messages-section content-width"><div className="empty-state"><div><MessageSquare size={29}/></div><h1>{t('messages')}</h1><p>{t(user?.role==='operator'?'operatorMessages':'messagesSignIn')}</p><button className="primary-button" onClick={onChooseAccount}>{t('selectAccount')}</button></div></section>;
  return <section className="messages-section content-width"><div className="section-heading"><div><span className="eyebrow dark">{t('orderCommunication')}</span><h1>{t('messages')}</h1><p>{t('messagesIntro')}</p></div><button className="secondary-button" disabled={loading||paging} onClick={()=>void loadInbox()}><RefreshCw size={16}/>{t('refresh')}</button></div>
    <div className={`messages-layout ${target?'thread-open':''}`}><aside className="surface inbox-panel"><div className="inbox-heading"><h2><Inbox size={18}/>{t('inbox')}</h2><span className="inbox-local">{t('localOnly')}</span></div>{hasStore&&!initialContext&&<div className="inbox-filters" aria-label={t('messageContext')}>{(['all','buyer','seller'] as const).map(context=><button key={context} aria-pressed={filter===context} className={filter===context?'active':''} onClick={()=>setFilter(context)}>{t(context==='all'?'allMessages':context==='buyer'?'personalContext':'storeContext')}</button>)}</div>}
      {error&&<div className="error-box" role="alert">{t(error)}<button onClick={()=>void loadInbox()}>{t('retry')}</button></div>}
      {loading&&!rows.length?<div className="loading-state"><span className="spinner"/>{t('loadingMessages')}</div>:!visible.length?<div className="inbox-empty"><MessageSquare size={27}/><h3>{t('noConversations')}</h3><p>{t('noConversationsHint')}</p><button className="text-button" onClick={()=>onOrders(filter==='seller'?'seller':'buyer')}>{t('viewRequests')}</button></div>:<div className="inbox-list">{visible.map(row=><button key={`${row.context}:${row.orderId}`} className={`inbox-row ${target?.orderId===row.orderId&&target.context===row.context?'active':''} ${row.unreadCount?'has-unread':''}`} onClick={()=>onSelect({orderId:row.orderId,context:row.context})}><div className="inbox-row-top"><span className={`context-label context-${row.context}`}>{row.context==='seller'?<Store size={12}/>:<UserRound size={12}/>} {t(row.context==='seller'?'storeContext':'personalContext')}</span><time dateTime={row.latestMessage.createdAt}>{formatDate(row.latestMessage.createdAt,locale)}</time></div><h3>{row.context==='seller'?privateDemoIdentity(row.buyerName,locale,row.orderId):row.storeName[locale]}</h3><div className="inbox-order">{t('requestNumber')} <bdi>{orderReference(row.orderId)}</bdi><span>·</span>{t(row.context==='seller'&&row.orderStatus==='awaiting_customer'?'awaitingBuyer':row.orderStatus)}</div><div className="inbox-preview"><p dir="auto">{row.latestMessage.demoText?.[locale]??row.latestMessage.text}</p>{row.unreadCount>0&&<span className="unread-badge" aria-label={`${t('unreadMessages')}: ${formatNumber(row.unreadCount,locale)}`}>{formatNumber(row.unreadCount,locale)}</span>}</div></button>)}</div>}{more&&<button className="inbox-more" disabled={paging||loading} onClick={()=>void loadMore()}><ChevronDown size={16}/>{t(paging?'loadingMessages':'moreConversations')}</button>}</aside>
      {target?<ConversationPanel key={`${user!.id}:${target.context}:${target.orderId}`} locale={locale} user={user!} target={target} drafts={drafts} onBack={()=>onSelect(null)} onRead={readChanged} onChanged={threadChanged} onBusy={onBusy}/>:<div className="surface conversation-placeholder"><span><MessageSquare size={34}/></span><h2>{t('chooseConversation')}</h2><p>{t('chooseConversationHint')}</p><div><FileText size={17}/>{t('conversationFromOrder')}</div></div>}
    </div>
  </section>;
}

type PanelProps={draftAccountId?:string;locale:Locale;user:TradingUser;target:MessageTarget;drafts:RefObject<MessageDraftStore>;onBack:()=>void;onRead:(orderId:string,context:MessageContext,count:number)=>void;onChanged:()=>void;onBusy:(busy:boolean)=>void};
export function ConversationPanel({locale,user,target,drafts,onBack,onRead,onChanged,onBusy,draftAccountId=user.id}:PanelProps){
  const t=(key:string)=>translate(locale,key);
  const draftKey=`${target.context}:${target.orderId}`;
  const [,rerender]=useState(0);
  const [messages,setMessages]=useState<Message[]>([]);
  const [productId,setProductId]=useState<string|null>(null);
  const [order,setOrder]=useState<OrderSummary|null>(null);
  const [loading,setLoading]=useState(true);
  const [paging,setPaging]=useState(false);
  const [error,setError]=useState('');
  const [readError,setReadError]=useState('');
  const [nextBefore,setNextBefore]=useState<string|null>(null);
  const [visible,setVisible]=useState(true);
  const [newBelow,setNewBelow]=useState(false);
  const [loadedIds,setLoadedIds]=useState(new Set<string>());
  const scroll=useRef<HTMLDivElement>(null);
  const live=useRef(true);
  const requests=useRef(new Set<AbortController>());
  const sendRequest=useRef<AbortController|null>(null);
  const pollRequest=useRef<AbortController|null>(null);
  const pollAfter=useRef<string|null>(null);
  const initialDone=useRef(false);
  const shouldScroll=useRef(true);
  const readCursor=useRef<string|null>(null);
  const readRequest=useRef<AbortController|null>(null);
  const observedIds=useRef(new Set<string>());
  const readTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const readDraft=useCallback(()=>drafts.current.accountId===draftAccountId?drafts.current.entries[draftKey]??emptyDraft():emptyDraft(),[drafts,draftAccountId,draftKey]);
  const updateDraft=useCallback((next:Draft)=>{if(drafts.current.accountId!==draftAccountId)return;drafts.current.entries[draftKey]=next;if(live.current)rerender(n=>n+1);},[drafts,draftAccountId,draftKey]);
  const draft=readDraft();
  const path=`orders/${encodeURIComponent(target.orderId)}/messages`;
  const atBottom=()=>{const element=scroll.current;return !element||element.scrollHeight-element.scrollTop-element.clientHeight<90;};
  const acceptPage=useCallback((page:ThreadPage,initial=false)=>{
    if(!live.current)return;
    shouldScroll.current=initial||atBottom();
    setMessages(prior=>combineMessages(prior,page.messages));setLoadedIds(prior=>new Set([...prior,...page.messages.map(message=>message.id)]));
    if(initial){setNextBefore(page.nextBefore);readCursor.current=page.readUpTo;}
    if(page.messages.length){const latest=page.messages[page.messages.length-1].id;if(!pollAfter.current||newer(latest,pollAfter.current))pollAfter.current=latest;}
    if(!shouldScroll.current&&page.messages.some(message=>message.senderContext!==target.context))setNewBelow(true);
  },[target.context]);
  const refresh=useCallback(async(quiet=false)=>{
    if(!live.current||document.visibilityState==='hidden'||(pollRequest.current&&!pollRequest.current.signal.aborted))return;
    const controller=new AbortController();pollRequest.current=controller;requests.current.add(controller);
    if(!quiet)setError('');
    try{
      if(!initialDone.current){const [page,summary]=await Promise.all([api<ThreadPage>(`${path}?context=${target.context}&limit=30`,'GET',undefined,{signal:controller.signal}),api<{order:OrderSummary}>(`orders/${encodeURIComponent(target.orderId)}`,'GET',undefined,{signal:controller.signal})]);if(controller.signal.aborted||!live.current)return;setOrder(summary.order);acceptPage(page,true);initialDone.current=true;setLoading(false);}
      else{let after=pollAfter.current;let more=true;while(more&&!controller.signal.aborted&&live.current&&pageVisible()){const page=await api<ThreadPage>(`${path}?context=${target.context}&limit=30${after?`&after=${encodeURIComponent(after)}`:''}`,'GET',undefined,{signal:controller.signal});if(controller.signal.aborted||!live.current)return;acceptPage(page,!after);after=page.nextAfter;more=Boolean(after);}}
      if(live.current&&!controller.signal.aborted)setError('');
    }catch(e){if(live.current&&!controller.signal.aborted&&!isAbort(e))setError(e instanceof ApiError?e.code:'connectionError');}
    finally{requests.current.delete(controller);if(pollRequest.current===controller){pollRequest.current=null;if(live.current&&!controller.signal.aborted)setLoading(false);}}
  },[path,target.context,target.orderId,acceptPage]);
  const markVisible=useCallback(async()=>{
    if(!live.current||document.visibilityState==='hidden'||(readRequest.current&&!readRequest.current.signal.aborted))return;
    const ids=[...observedIds.current];if(!ids.length)return;
    const messageId=ids.reduce((last,id)=>newer(id,last)?id:last);
    if(readCursor.current&&!newer(messageId,readCursor.current))return;
    const controller=new AbortController();readRequest.current=controller;requests.current.add(controller);
    try{const result=await api<{readUpTo:string;unreadCount:number}>(`${path}/read`,'POST',{context:target.context,messageId},{signal:controller.signal});if(live.current&&!controller.signal.aborted){readCursor.current=result.readUpTo;setReadError('');onRead(target.orderId,target.context,result.unreadCount);}}
    catch(e){if(live.current&&!controller.signal.aborted&&!isAbort(e))setReadError('readProgressError');}
    finally{requests.current.delete(controller);if(readRequest.current===controller)readRequest.current=null;}
  },[path,target.context,target.orderId,onRead]);
  useEffect(()=>{
    live.current=true;setVisible(document.visibilityState!=='hidden');
    const saved=readDraft();if(saved.status==='sending')updateDraft({...saved,status:'error',error:'sendUncertain',uncertain:true});
    void refresh();const interval=setInterval(()=>void refresh(true),10000);
    const visibility=()=>{const active=document.visibilityState!=='hidden';setVisible(active);if(!active){requests.current.forEach(controller=>controller.abort());observedIds.current.clear();}else void refresh(true);};
    document.addEventListener('visibilitychange',visibility);
    return()=>{live.current=false;clearInterval(interval);document.removeEventListener('visibilitychange',visibility);requests.current.forEach(controller=>controller.abort());sendRequest.current?.abort();if(readTimer.current)clearTimeout(readTimer.current);const savedDraft=readDraft();if(savedDraft.status==='sending')updateDraft({...savedDraft,status:'error',error:'sendUncertain',uncertain:true});onBusy(false);};
  },[refresh,readDraft,updateDraft,onBusy]);
  useEffect(()=>{if(shouldScroll.current&&scroll.current){scroll.current.scrollTop=scroll.current.scrollHeight;setNewBelow(false);}shouldScroll.current=false;},[messages]);
  useEffect(()=>{
    const element=scroll.current;if(!element||!visible||productId)return;
    observedIds.current.clear();
    const observer=new IntersectionObserver(entries=>{for(const entry of entries){const id=(entry.target as HTMLElement).dataset.messageId;if(!id)continue;if(entry.isIntersecting)observedIds.current.add(id);else observedIds.current.delete(id);}if(readTimer.current)clearTimeout(readTimer.current);readTimer.current=setTimeout(()=>void markVisible(),350);},{root:null,threshold:1});
    element.querySelectorAll<HTMLElement>('[data-message-id]').forEach(node=>{if(node.dataset.messageId&&loadedIds.has(node.dataset.messageId))observer.observe(node);});
    return()=>{observer.disconnect();observedIds.current.clear();if(readTimer.current)clearTimeout(readTimer.current);};
  },[messages,loadedIds,visible,markVisible,productId]);
  const older=async()=>{if(!nextBefore||paging)return;setPaging(true);setError('');const element=scroll.current;const oldHeight=element?.scrollHeight??0;const oldTop=element?.scrollTop??0;const controller=new AbortController();requests.current.add(controller);try{const page=await api<ThreadPage>(`${path}?context=${target.context}&limit=30&before=${encodeURIComponent(nextBefore)}`,'GET',undefined,{signal:controller.signal});if(!live.current||controller.signal.aborted)return;shouldScroll.current=false;setMessages(prior=>combineMessages(prior,page.messages));setLoadedIds(prior=>new Set([...prior,...page.messages.map(message=>message.id)]));setNextBefore(page.nextBefore);requestAnimationFrame(()=>{if(live.current&&element)element.scrollTop=oldTop+element.scrollHeight-oldHeight;});}catch(e){if(live.current&&!controller.signal.aborted)setError(e instanceof ApiError?e.code:'connectionError');}finally{requests.current.delete(controller);if(live.current)setPaging(false);}};
  const send=async(e:FormEvent)=>{
    e.preventDefault();const current=readDraft();if(current.status==='sending')return;
    const text=current.attempt?.text??current.text.trim();if(!text||[...text].length>4000){updateDraft({...current,status:'error',error:'invalid_message',uncertain:false});return;}
    const attempt=current.attempt??{key:crypto.randomUUID(),text};updateDraft({...current,text,attempt,status:'sending',error:undefined,uncertain:false});onBusy(true);
    const controller=new AbortController();sendRequest.current=controller;
    try{const result=await api<{threadId:string;message:Message;replayed:boolean}>(path,'POST',{context:target.context,text:attempt.text,idempotencyKey:attempt.key},{signal:controller.signal});if(!live.current||controller.signal.aborted)return;shouldScroll.current=true;setMessages(prior=>combineMessages(prior,[result.message]));updateDraft({text:'',status:'saved'});onChanged();await refresh(true);}
    catch(error){const latest=readDraft();if(latest.attempt?.key!==attempt.key||sendRequest.current!==controller)return;const definitive=error instanceof ApiError&&error.status!==undefined&&error.status>=400&&error.status<500&&error.status!==408&&error.status!==429;updateDraft({...latest,status:'error',error:controller.signal.aborted?'sendUncertain':error instanceof ApiError?error.code:'connectionError',attempt:definitive?undefined:attempt,uncertain:!definitive});}
    finally{if(sendRequest.current===controller){sendRequest.current=null;if(live.current)onBusy(false);}}
  };
  const changeText=(text:string)=>{if(readDraft().attempt)return;updateDraft({text,status:'editing'});};
  const RightArrow=locale==='ar'?ArrowLeft:ArrowRight;
  const incomingName=target.context==='seller'?(order?privateDemoIdentity(order.buyerName,locale,order.id):undefined):order?.storeName[locale];
  return <article className="surface conversation-panel"><header className="conversation-header"><button className="conversation-back icon-button" onClick={onBack} aria-label={t('backInbox')}><ArrowLeft size={18}/></button><span className="conversation-avatar">{target.context==='seller'?<UserRound size={23}/>:<Store size={23}/>}</span><div><span className={`context-label context-${target.context}`}>{t(target.context==='seller'?'storeContext':'personalContext')}</span><h2>{incomingName||t('conversation')}</h2><p>{t('requestNumber')} <bdi>{orderReference(target.orderId)}</bdi>{order&&<> · {t(order.status)}</>}</p></div><button className="icon-button" onClick={()=>void refresh()} disabled={loading} aria-label={t('refreshMessages')}><RefreshCw size={17}/></button></header>
    {order?.vehicle&&<details className="conversation-vehicle"><summary>{order.vehicle.nickname} · <bdi>…{order.vehicle.vinLast4}</bdi></summary><VehicleSnapshotCard vehicle={order.vehicle} contextMode={order.contextMode} locale={locale}/></details>}<div className="conversation-notice"><FileText size={14}/>{t('messagesNotTerms')}</div>
    {error&&<div className="error-box conversation-error" role="alert">{t(error)}<button onClick={()=>void refresh()}>{t('retry')}</button></div>}
    <div className="message-scroll" ref={scroll} tabIndex={0} aria-label={t('conversationHistory')} onScroll={()=>{if(atBottom())setNewBelow(false);}}>
      {order&&<div className="order-chat-products">{orderProductCards(order).map((snapshot,index)=><ProductCard key={snapshot.offerId+":"+index} snapshot={snapshot} locale={locale} onOpen={()=>setProductId(snapshot.offerId)}/>)}</div>}
      {nextBefore&&<button className="older-messages" disabled={paging} onClick={()=>void older()}><ChevronDown size={15}/>{t(paging?'loadingMessages':'olderMessages')}</button>}
      {loading?<div className="loading-state"><span className="spinner"/>{t('loadingMessages')}</div>:!messages.length?<div className="conversation-empty"><span><MessageSquare size={28}/></span><h3>{t('firstMessage')}</h3><p>{t('firstMessageHint')}</p></div>:<div className="message-list">{messages.map(message=><div key={message.id} className={`message-bubble ${message.senderContext===target.context?'outgoing':'incoming'}`}><div className="message-sender"><span>{privateDemoIdentity(message.senderName,locale,target.orderId)}</span><small>{t(message.senderContext==='seller'?'fromStore':'fromBuyer')}</small></div><p dir="auto">{message.demoText?.[locale]??message.text}</p><time data-message-id={message.id} dateTime={message.createdAt}>{formatDate(message.createdAt,locale)}</time></div>)}</div>}
    </div>
    {newBelow&&<button className="new-messages-button" onClick={()=>{if(scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;setNewBelow(false);}}><ChevronDown size={15}/>{t('newMessagesBelow')}</button>}
    {readError&&<div className="read-progress-error"><span>{t(readError)}</span><button onClick={()=>void markVisible()}>{t('retry')}</button></div>}
    <form className="message-composer" onSubmit={send}><div className="composer-identity">{target.context==='seller'?<Store size={15}/>:<UserRound size={15}/>}<span>{t(target.context==='seller'?'writingAsStore':'writingAsBuyer')} <b>{user.name}</b></span></div><label className="sr-only" htmlFor="message-text">{t('messageText')}</label><textarea id="message-text" rows={3} dir="auto" value={draft.text} maxLength={8000} disabled={Boolean(draft.attempt)||loading||!order} placeholder={t('messagePlaceholder')} onChange={e=>changeText(e.target.value)} aria-describedby="draft-policy message-limit"/>
      {draft.status==='error'&&<div className="composer-error" role="alert"><span>{t(draft.error??'connectionError')}</span>{draft.uncertain&&<small>{t('sendUncertainHint')}</small>}</div>}
      <div className="composer-footer"><div><p id="draft-policy">{t('draftPolicy')}</p><span id="message-limit" className={[...draft.text].length>4000?'message-limit invalid':'message-limit'}>{formatNumber([...draft.text].length,locale)} / {formatNumber(4000,locale)}</span>{draft.status==='sending'&&<span className="message-save-state" role="status"><span className="spinner small"/>{t('savingMessage')}</span>}{draft.status==='saved'&&<span className="message-save-state" role="status"><Check size={13}/>{t('messageSaved')}</span>}</div><button className="primary-button" type="submit" disabled={draft.status==='sending'||loading||!order||!draft.text.trim()||[...draft.text].length>4000}><Send size={16}/>{t(draft.status==='sending'?'savingMessage':draft.attempt?'retrySameMessage':'sendMessage')}<RightArrow size={15}/></button></div>
    </form>
    {productId&&<ConversationProduct id={target.orderId} productPath={"orders/"+encodeURIComponent(target.orderId)+"/products/"+encodeURIComponent(productId)} locale={locale} onClose={()=>setProductId(null)}/>}
  </article>;
}
