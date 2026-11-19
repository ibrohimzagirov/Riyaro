'use client';
import {useEffect,useState} from 'react';
import type {Locale} from '@/lib/i18n';
import type {StorageOptions} from '@/lib/product-record';
import {productRecordCopy} from '@/lib/product-record-copy';
import {api,ApiError} from './client-api';
export default function ProductStorage({offerId,locale,revision}:{offerId:string;locale:Locale;revision:number}){
 const c=productRecordCopy(locale),path='seller/inventory/'+encodeURIComponent(offerId)+'/storage';
 const [data,setData]=useState<StorageOptions|null>(null),[error,setError]=useState(''),[editing,setEditing]=useState(false),[busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[warehouse,setWarehouse]=useState(''),[location,setLocation]=useState('');
 useEffect(()=>{const abort=new AbortController();setData(null);setError('');setEditing(false);setSaved(false);void api<StorageOptions>(path,'GET',undefined,{signal:abort.signal}).then(d=>{if(!abort.signal.aborted)setData(d);}).catch(()=>{if(!abort.signal.aborted)setError(c.loadError);});return()=>abort.abort();},[path,revision,c.loadError]);
 async function save(){if(!data||busy)return;setBusy(true);setError('');try{setData(await api<StorageOptions>(path,'PUT',{expectedVersion:data.storage.version,warehouseId:warehouse||null,locationId:location||null}));setEditing(false);setSaved(true);}catch(e){setError(e instanceof ApiError&&e.code==='VERSION_CONFLICT'?c.conflict:c.error);}finally{setBusy(false);}}
 return <section className="product-storage" aria-label={c.storage}>
  {data&&<><dl className="conversation-product-facts"><div><dt>{c.warehouse}</dt><dd>{data.storage.warehouseName??c.unknown}{data.storage.warehouseStatus==='archived'&&<small>{c.archived}</small>}</dd></div><div><dt>{c.location}</dt><dd>{data.storage.locationName??c.unknown}</dd></div></dl>
  {data.canEdit&&!editing&&<button className="text-button" onClick={()=>{setWarehouse(data.storage.warehouseId??'');setLocation(data.storage.locationId??'');setEditing(true);setSaved(false);setError('');}}>{c.edit}</button>}
  {editing&&<form onSubmit={e=>{e.preventDefault();void save();}}><div className="product-storage-fields"><label>{c.warehouse}<select value={warehouse} disabled={busy} onChange={e=>{setWarehouse(e.target.value);setLocation('');}}><option value="">{c.unknown}</option>{data.warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}</select></label><label>{c.location}<select value={location} disabled={busy||!warehouse} onChange={e=>setLocation(e.target.value)}><option value="">{c.unknown}</option>{data.warehouses.find(w=>w.id===warehouse)?.locations.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label></div>{data.warehouses.length===0&&<p>{c.empty}</p>}<div className="product-storage-actions"><button className="primary-button" disabled={busy}>{busy?c.saving:c.save}</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>setEditing(false)}>{c.cancel}</button></div></form>}</>}
  {saved&&<p role="status">{c.saved}</p>}{error&&<p role="alert">{error}</p>}
 </section>;
}
