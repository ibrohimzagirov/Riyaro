'use client';
import {useEffect,useRef,useState,type RefObject} from 'react';
import SelectionChatCard from './SelectionChatCard';
import {ArrowLeft,Send} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import {translate} from '@/lib/i18n';
import type {FitmentRequest} from '@/lib/vehicle-types';
import {formatDate} from '@/lib/format';
import {vehicleError} from '@/lib/vehicle-copy';
import {api,ApiError} from './client-api';
type ChatMessage={id:string;senderName:string;senderContext:'buyer'|'seller';text:string;createdAt:string};
type Page={request:FitmentRequest;messages:ChatMessage[];nextBefore:string|null};
export type SelectionDrafts=RefObject<Record<string,{text:string;key?:string;attempt?:string}>>;
export const selectionChatCopy=(locale:Locale)=>({ru:{chat:'Переписка по заявке',open:'Перейти в сообщения',back:'Назад',send:'Отправить',write:'Сообщение',more:'Ранее',request:'Заявка',empty:'Напишите сообщение покупателю или магазину.'},en:{chat:'Request conversation',open:'Open messages',back:'Back',send:'Send',write:'Message',more:'Earlier',request:'Request',empty:'Write to the buyer or store.'},ar:{chat:'محادثة الطلب',open:'فتح الرسائل',back:'رجوع',send:'إرسال',write:'رسالة',more:'الأقدم',request:'الطلب',empty:'اكتب رسالة للمشتري أو المتجر.'}}[locale]);
export default function SelectionMessages({id,context,locale,drafts,onBack,onBusy,onChanged,onOpenRequest}:{id:string;context:'buyer'|'seller';locale:Locale;drafts:SelectionDrafts;onBack:()=>void;onBusy:(busy:boolean)=>void;onChanged:()=>void;onOpenRequest:(id:string)=>void}){
 const c=selectionChatCopy(locale),key=context+':'+id;const [data,setData]=useState<Page|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[text,setText]=useState(drafts.current[key]?.text??'');
 const scroll=useRef<HTMLDivElement>(null),bottom=useRef(true),pending=useRef(false),live=useRef(true),abort=useRef<AbortController|null>(null);
 const path=`fitment/requests/${encodeURIComponent(id)}/messages?context=${context}`;
 useEffect(()=>{live.current=true;let fetching=false;const controller=new AbortController();
  const load=async()=>{if(fetching||document.visibilityState==='hidden')return;fetching=true;try{const page=await api<Page>(path,'GET',undefined,{signal:controller.signal});if(!live.current||controller.signal.aborted)return;setData(old=>{if(!old)return page;const map=new Map(old.messages.map(m=>[m.id,m]));page.messages.forEach(m=>map.set(m.id,m));return {...page,nextBefore:old.nextBefore,messages:[...map.values()].sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1)};});setError('');}catch(e){if(!controller.signal.aborted){if(e instanceof ApiError&&[401,403,404].includes(e.status??0))setData(null);setError(e instanceof ApiError?e.code:'connectionError');}}finally{fetching=false;if(!controller.signal.aborted)setLoading(false);}};
  void load();const timer=setInterval(()=>void load(),15000);return()=>{live.current=false;controller.abort();abort.current?.abort();clearInterval(timer);};
 },[path]);
 useEffect(()=>{if(bottom.current&&scroll.current)scroll.current.scrollTop=scroll.current.scrollHeight;},[data]);
 const send=async()=>{if(pending.current||!text.trim()||!data)return;pending.current=true;setBusy(true);onBusy(true);setError('');const draft=drafts.current[key]??{text};if(draft.attempt!==text.trim()){draft.key=crypto.randomUUID();draft.attempt=text.trim();}draft.text=text;drafts.current[key]=draft;const controller=new AbortController();abort.current=controller;
 try{await api(path,'POST',{message:draft.attempt,idempotencyKey:draft.key},{signal:controller.signal});if(!live.current)return;drafts.current[key]={text:''};setText('');bottom.current=true;const page=await api<Page>(path,'GET',undefined,{signal:controller.signal});if(live.current){setData(page);onChanged();}}catch(e){if(live.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{pending.current=false;if(live.current)setBusy(false);onBusy(false);}};
 const more=async()=>{if(!data?.nextBefore||busy)return;setBusy(true);try{const page=await api<Page>(path+'&before='+encodeURIComponent(data.nextBefore));if(live.current){bottom.current=false;setData(old=>old?{...old,messages:[...page.messages,...old.messages.filter(m=>!page.messages.some(n=>n.id===m.id))],nextBefore:page.nextBefore}:page);}}catch(e){if(live.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{if(live.current)setBusy(false);}};
 const changed=useRef(onChanged);changed.current=onChanged;
 const acknowledged=useRef('');
 useEffect(()=>{
  if(!data||document.visibilityState==='hidden')return;
  const readUpTo=data.messages.at(-1)?.id??'0',readVersion=data.request.version;
  const marker=readUpTo+':'+readVersion;if(acknowledged.current===marker)return;
  const controller=new AbortController();
  void api(`fitment/requests/${encodeURIComponent(id)}/messages/read?context=${context}`,'POST',{readUpTo,readVersion},{signal:controller.signal}).then(()=>{if(!controller.signal.aborted){acknowledged.current=marker;changed.current();}}).catch(()=>{});
  return()=>controller.abort();
 },[data,id,context]);
 const r=data?.request;
 const legacy=r?[...(r.message?[{id:'initial',senderName:r.buyerName,senderContext:'buyer' as const,text:r.message,createdAt:r.createdAt}]:[]),...r.history.filter(e=>e.decision!=='submitted'&&e.message).map(e=>({id:'event:'+e.id,senderName:e.actorName,senderContext:(e.decision==='customer_reply'?'buyer':'seller') as 'buyer'|'seller',text:e.message!,createdAt:e.createdAt}))]:[];
 const messages=[...legacy,...(data?.messages??[])].sort((a,b)=>Date.parse(a.createdAt)-Date.parse(b.createdAt)||a.id.localeCompare(b.id));
 return <div className="product-chat-thread"><header><button className="icon-button" aria-label={c.back} disabled={busy} onClick={onBack}><ArrowLeft size={20}/></button><div className="product-thread-person"><strong>{r?(context==='seller'?r.buyerName:r.storeName[locale]):c.chat}</strong><small>{r?.query??c.chat}</small></div></header>
 {error&&<p className="error-box" role="alert">{vehicleError(locale,error)}</p>}
 {r&&<div className="selection-chat-context"><SelectionChatCard request={r} locale={locale} onOpen={onOpenRequest} disabled={busy}/></div>}
 <div className="product-chat-history" ref={scroll} onScroll={()=>{const el=scroll.current;if(el)bottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;}}>{loading&&<p role="status">{translate(locale,'loading')}</p>}{data?.nextBefore&&<button className="text-button" disabled={busy} onClick={()=>void more()}>{c.more}</button>}{messages.map(m=><article key={m.id} className={m.senderContext===context?'own':''}><small>{m.senderName}</small><p dir="auto">{m.text}</p><time dateTime={m.createdAt}>{formatDate(m.createdAt,locale)}</time></article>)}{!loading&&!messages.length&&<p>{c.empty}</p>}</div>
 <form className="product-chat-composer" onSubmit={e=>{e.preventDefault();void send();}}><label>{c.write}<textarea aria-label={c.write} dir="auto" maxLength={2000} value={text} disabled={busy||!data} onChange={e=>{setText(e.target.value);drafts.current[key]={...drafts.current[key],text:e.target.value};}}/></label><div><button className="primary-button" disabled={busy||!text.trim()||!data} type="submit"><Send size={18}/>{c.send}</button></div></form></div>;
}
