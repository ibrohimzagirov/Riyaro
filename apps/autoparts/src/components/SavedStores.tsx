'use client';
import {useEffect,useRef,useState} from 'react';
import {Bookmark,Store} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import {purchaseCopy} from '@/lib/purchase-policy';
import {api,apiWorkspaceScope} from './client-api';
import './SavedStores.css';
type Saved={id:string;name:Record<Locale,string>;branch:string;city:string;available:boolean};
// Share only concurrent reads within the same account/workspace; no persistent client cache.
const pendingLists=new Map<string,Promise<{stores:Saved[]}>>();
function listStores(){const scope=apiWorkspaceScope();let pending=pendingLists.get(scope);if(!pending){pending=api<{stores:Saved[]}>('saved-stores').finally(()=>pendingLists.delete(scope));pendingLists.set(scope,pending);}return pending;}
const changedEvent='ghiyaro:saved-stores';
export function SaveStoreButton({locale,branchId}:{locale:Locale;branchId:string}){
 const c=purchaseCopy(locale),[saved,setSaved]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const active=useRef(false);
 useEffect(()=>{
  active.current=true;const a=new AbortController();setSaved(null);setError(false);
  const changed=(event:Event)=>{const detail=(event as CustomEvent<{branchId:string;saved:boolean}>).detail;if(detail.branchId===branchId)setSaved(detail.saved);};
  window.addEventListener(changedEvent,changed);
  listStores().then(r=>{if(!a.signal.aborted)setSaved(r.stores.some(s=>s.id===branchId));}).catch(()=>{if(!a.signal.aborted)setError(true);});
  return()=>{active.current=false;a.abort();window.removeEventListener(changedEvent,changed);};
 },[branchId,revision]);
 async function toggle(){
  if(saved===null||busy)return;setBusy(true);setError(false);
  try{await api(`saved-stores/${encodeURIComponent(branchId)}`,saved?'DELETE':'PUT',{});if(active.current){setSaved(!saved);window.dispatchEvent(new CustomEvent(changedEvent,{detail:{branchId,saved:!saved}}));}}
  catch{if(active.current)setError(true);}finally{if(active.current)setBusy(false);}
 }
 return <><button type="button" className="secondary-button" disabled={busy||(saved===null&&!error)} aria-pressed={saved===true} onClick={()=>saved===null?setRevision(n=>n+1):void toggle()}><Bookmark size={16} fill={saved?'currentColor':'none'}/>{saved?c.remove:c.save}</button>{error&&<p role="alert">{c.error}</p>}</>;
}
export function SavedStores({locale,onOpen}:{locale:Locale;onOpen:(id:string)=>void}){
 const c=purchaseCopy(locale),[open,setOpen]=useState(false),[stores,setStores]=useState<Saved[]>([]),[error,setError]=useState(false),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{const refresh=()=>setRevision(n=>n+1);window.addEventListener(changedEvent,refresh);return()=>window.removeEventListener(changedEvent,refresh);},[]);
 useEffect(()=>{
  if(!open)return;const a=new AbortController();setLoading(true);setError(false);
  listStores().then(r=>{if(!a.signal.aborted)setStores(r.stores);}).catch(()=>{if(!a.signal.aborted)setError(true);}).finally(()=>{if(!a.signal.aborted)setLoading(false);});
  return()=>a.abort();
 },[open,revision]);
 return <section className="saved-stores"><button type="button" className="secondary-button" aria-expanded={open} onClick={()=>setOpen(!open)}><Bookmark size={18}/>{c.saved}</button>{open&&<div className="vin-store-grid" aria-busy={loading}>{error?<p role="alert">{c.error}</p>:!loading&&!stores.length?<p>{c.empty}</p>:stores.map(s=><article key={s.id}><Store size={20}/><div><h3>{s.name[locale]||s.name.en}</h3><p>{s.branch} · {s.city}</p></div><button type="button" className="secondary-button" disabled={!s.available} onClick={()=>onOpen(s.id)}>{c.open}</button><SaveStoreButton locale={locale} branchId={s.id}/></article>)}</div>}</section>;
}
