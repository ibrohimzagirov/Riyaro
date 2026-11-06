'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {Locale} from '@/lib/i18n';
import {formatDate} from '@/lib/format';
import {commerceCopy as copy,commerceError} from '@/lib/commerce-copy';
import {sellerCopy,sellerError} from '@/lib/seller-copy';
import type {OrderIssue,IssueReason,Fulfillment} from '@/lib/seller-types';
import {api,ApiError} from './client-api';
import {VehicleDialog} from './VehicleWorkspace';
import './OrderSupport.css';

type Item={offerId:string;quantity:number;partNumber:string;brand:string;name:{ar:string;en:string;ru:string}};
export default function OrderSupport({orderId,status,items,locale,context}:{orderId:string;status:string;items:Item[];locale:Locale;context:'buyer'|'seller'}){
 const c=(key:Parameters<typeof copy>[1])=>copy(locale,key);const s=(key:Parameters<typeof sellerCopy>[1])=>sellerCopy(locale,key);
 const[issues,setIssues]=useState<OrderIssue[]>([]),[fulfillment,setFulfillment]=useState<Fulfillment|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const[creating,setCreating]=useState(false),[replyTo,setReplyTo]=useState<OrderIssue|null>(null),[message,setMessage]=useState(''),[reason,setReason]=useState<IssueReason>('other'),[quantities,setQuantities]=useState<Record<string,string>>({}),[busy,setBusy]=useState(false);
 const[formError,setFormError]=useState('');const[progressNote,setProgressNote]=useState('');const[progressBusy,setProgressBusy]=useState(false);const sequence=useRef(0),keys=useRef(new Map<string,string>());
 const load=useCallback(async()=>{const seq=++sequence.current;setLoading(true);setError('');try{
  const [a,b]=await Promise.all([api<{issues:OrderIssue[]}>(`seller/issues?context=${context}&orderId=${encodeURIComponent(orderId)}`),status==='confirmed'?api<{fulfillment:Fulfillment}>(`seller/orders/${orderId}/fulfillment?context=${context}`):Promise.resolve({fulfillment:null})]);
  if(seq===sequence.current){setIssues(a.issues);setFulfillment(b.fulfillment);}
 }catch(e){if(seq===sequence.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{if(seq===sequence.current)setLoading(false);}},[orderId,context,status]);
 useEffect(()=>{void load();return()=>{++sequence.current;};},[load]);
 const advance=async()=>{
  if(!fulfillment||progressBusy||context!=='seller')return;
  const next={awaiting_preparation:'preparing',preparing:'ready',ready:'completed',completed:null}[fulfillment.status];if(!next)return;
  setProgressBusy(true);setError('');try{const result=await api<{fulfillment:Fulfillment}>(`seller/orders/${encodeURIComponent(orderId)}/fulfillment`,'POST',{expectedVersion:fulfillment.version,status:next,message:progressNote.trim()||undefined});setFulfillment(result.fulfillment);setProgressNote('');}
  catch(e){const code=e instanceof ApiError?e.code:'connectionError';if(code==='VERSION_CONFLICT')await load();setError(code);}finally{setProgressBusy(false);}
 };
 const submit=async()=>{setBusy(true);setFormError('');try{
  if(replyTo){await api(`seller/issues/${replyTo.id}/reply`,'POST',{expectedVersion:replyTo.version,context:'buyer',message:message.trim()});}
  else {const chosen=items.filter(item=>quantities[item.offerId]!==undefined).map(item=>({offerId:item.offerId,quantity:Number(quantities[item.offerId])}));
   if(!chosen.length||chosen.some(item=>!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>(items.find(i=>i.offerId===item.offerId)?.quantity??0)))throw new ApiError('INVALID_ITEMS');
   const payload={orderId,reason,items:chosen,message:message.trim()};const serialized=JSON.stringify(payload);let key=keys.current.get(serialized);if(!key){key=crypto.randomUUID();keys.current.set(serialized,key);}
   await api('seller/issues','POST',{...payload,idempotencyKey:key});
  }
  setCreating(false);setReplyTo(null);setMessage('');await load();
 }catch(e){setFormError(e instanceof ApiError?e.code:'connectionError');}finally{setBusy(false);}};
 return <section className="order-support surface">
 {fulfillment&&<div className="order-fulfillment"><h2>{c('stage')}</h2><ol className="order-fulfillment-steps" aria-label={s('fulfillment')}>{(['awaiting_preparation','preparing','ready','completed'] as const).map((stage,index)=>{const current=['awaiting_preparation','preparing','ready','completed'].indexOf(fulfillment.status);return <li key={stage} className={index<=current?'reached':''} aria-current={stage===fulfillment.status?'step':undefined}><span aria-hidden="true">{index+1}</span>{s(stage)}</li>;})}</ol><p>{s('fulfillmentHint')}</p>{context==='seller'&&fulfillment.status!=='completed'&&<div className="order-fulfillment-action"><label className="field-label">{s('note')}<input value={progressNote} maxLength={500} disabled={progressBusy} onChange={event=>setProgressNote(event.target.value)}/></label><button className="primary-button" disabled={progressBusy||loading} onClick={()=>void advance()}>{progressBusy?s('loading'):s(fulfillment.status==='awaiting_preparation'?'startPreparing':fulfillment.status==='preparing'?'markReady':'markCompleted')}</button></div>}{fulfillment.history.length>0&&<details><summary>{c('terms')}</summary>{fulfillment.history.map(event=><p key={event.id}>{c(event.status)} · {event.actorName} · {formatDate(event.createdAt,locale)}{event.message&&<span dir="auto"> · {event.message}</span>}</p>)}</details>}</div>}
 <div className="section-heading"><div><h2>{c('issues')}</h2><p>{c('issueHint')}</p></div>{context==='buyer'&&!['cancelled','rejected'].includes(status)&&<button className="secondary-button" onClick={()=>{setCreating(true);setReplyTo(null);setMessage('');setReason('other');setQuantities({});setFormError('');}}>{c('issueCreate')}</button>}</div>
 {error&&<div className="error-box" role="alert">{error==='VERSION_CONFLICT'?sellerError(locale,error):commerceError(locale,error)}<button onClick={()=>void load()}>{c('retry')}</button></div>}
 {loading?<p role="status">…</p>:issues.length===0?<p>{c('emptyIssues')}</p>:issues.map(issue=><article className="order-issue" key={issue.id}><header><strong>{c(issue.reason)}</strong><span>{c(issue.status)}</span></header><p>{issue.items.map(item=>item.brand+' '+item.partNumber+' × '+item.quantity).join(' · ')}</p><ol>{issue.history.map(event=><li key={event.id}><p dir="auto">{event.message}</p><small>{event.actorName} · {formatDate(event.createdAt,locale)}</small></li>)}</ol>{context==='buyer'&&!['resolved','rejected'].includes(issue.status)&&<button className="text-button" onClick={()=>{setReplyTo(issue);setCreating(false);setMessage('');setFormError('');}}>{c('reply')}</button>}</article>)}
 {(creating||replyTo)&&<VehicleDialog locale={locale} title={c(replyTo?'reply':'issueCreate')} close={()=>{if(!busy){setCreating(false);setReplyTo(null);}}}><form className="vin-form" onSubmit={e=>{e.preventDefault();void submit();}}>
 <p>{c('issueHint')}</p>{!replyTo&&<><label className="field-label">{c('reason')}<select value={reason} disabled={busy} onChange={e=>setReason(e.target.value as IssueReason)}>{(['wrong_part','damage','cancellation','return_request','other'] as const).map(key=><option value={key} key={key}>{c(key)}</option>)}</select></label><fieldset><legend>{c('issueItems')}</legend>{items.filter(item=>item.quantity>0).map(item=><div className="issue-item" key={item.offerId}><label className="checkbox-label"><input type="checkbox" checked={quantities[item.offerId]!==undefined} disabled={busy} onChange={e=>setQuantities(previous=>{const next={...previous};if(e.target.checked)next[item.offerId]='1';else delete next[item.offerId];return next;})}/><span>{item.name[locale]} · <bdi>{item.partNumber}</bdi></span></label>{quantities[item.offerId]!==undefined&&<label className="field-label">{c('quantity')}<input type="number" min="1" max={item.quantity} required value={quantities[item.offerId]} disabled={busy} onChange={e=>setQuantities(previous=>({...previous,[item.offerId]:e.target.value}))}/></label>}</div>)}</fieldset></>}
 <label className="field-label">{c('comment')}<textarea dir="auto" rows={4} maxLength={2000} required value={message} disabled={busy} onChange={e=>setMessage(e.target.value)}/></label>{formError&&<p className="error-box" role="alert">{commerceError(locale,formError)}</p>}<button className="primary-button" disabled={busy||!message.trim()}>{c(replyTo?'sendReply':'send')}</button>
 </form></VehicleDialog>}
 </section>;
}
