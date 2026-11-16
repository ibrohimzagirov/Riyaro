"use client";
import {useCallback,useEffect,useState} from 'react';
import type {Locale} from '@/lib/i18n';
import {storeDeskCopy} from '@/lib/store-desk';
import {workshopCopy,workshopError} from '@/lib/workshop-copy';
import {api,ApiError} from './client-api';
import WorkshopPartners from './WorkshopPartners';
import WorkshopTrade,{type WorkshopOrder} from './WorkshopTrade';
import './Workshop.css';
export default function WorkshopStoreExtension({locale,permissions}:{locale:Locale;permissions:string[]}){
 const c=storeDeskCopy(locale);const partners=permissions.includes('partnership.manage')||permissions.includes('partnership.finance');const trade=permissions.includes('seller.orders');
 const [open,setOpen]=useState(partners?'partners':'orders'),[orders,setOrders]=useState<WorkshopOrder[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const load=useCallback(async(signal?:AbortSignal)=>{setLoading(true);setError('');if(!trade){setOrders([]);setLoading(false);return;}try{const all:WorkshopOrder[]=[];let after:string|null=null;do{const result:{orders:WorkshopOrder[];next:string|null}=await api('workshop-trade'+(after?'?after='+encodeURIComponent(after):''),'GET',undefined,{signal});all.push(...result.orders);after=result.next;}while(after);if(!signal?.aborted)setOrders(all);}catch(e){if(!signal?.aborted)setError(e instanceof ApiError?e.code:'error');}finally{if(!signal?.aborted)setLoading(false);}},[trade]);
 useEffect(()=>{if(!partners&&!trade){setLoading(false);return;}const controller=new AbortController();void load(controller.signal);return()=>controller.abort();},[load,partners,trade]);
 return <section className="content-width store-partners-page"><header><h1>{c.partners}</h1><p>{c.partnerHint}</p></header><nav className="store-section-navigation" aria-label={c.partners}>{partners&&<button aria-current={open==='partners'?'page':undefined} onClick={()=>setOpen('partners')}>{c.partners}</button>}{trade&&<button aria-current={open==='orders'?'page':undefined} onClick={()=>setOpen('orders')}>{c.partnerOrders}</button>}</nav>{loading?<p role="status">{workshopCopy(locale,'loading')}</p>:error?<div className="error-box" role="alert">{workshopError(locale,error)}<button className="secondary-button" onClick={()=>void load()}>{workshopCopy(locale,'retry')}</button></div>:!partners&&!trade?<p>{workshopError(locale,'FORBIDDEN')}</p>:open==='partners'&&partners?<WorkshopPartners showTitle={false} locale={locale} store permissions={permissions} orders={orders}/>:trade?<WorkshopTrade locale={locale} store orders={orders} onReload={()=>load()}/>:null}</section>;
}
