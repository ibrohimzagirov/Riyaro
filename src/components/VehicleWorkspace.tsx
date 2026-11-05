'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { CarFront, Check, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import { type Locale } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import { type Vehicle, type VehicleDetails, type VehicleGarage, type VehicleResolution } from '@/lib/vehicle-types';
import { vehicleCopy, vehicleError, type VehicleCopyKey } from '@/lib/vehicle-copy';
import { api, ApiError } from './client-api';
import { buyerCopy, type BuyerCopyKey } from '@/lib/buyer-copy';
import './VehicleWorkspace.css';

export function VehicleDialog({ title, close, locale, children, wide = false }: { title:string; close:()=>void; locale:Locale; children:ReactNode; wide?:boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const node=ref.current; const trigger=document.activeElement; node?.showModal(); return()=>{node?.close();if(trigger instanceof HTMLElement&&trigger.isConnected) trigger.focus({preventScroll:true});}; },[]);
  return <dialog ref={ref} className={`modal vin-modal ${wide?'wide':''}`} aria-label={title} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}><div className="modal-inner"><div className="modal-head"><h2>{title}</h2><button className="icon-button" aria-label={vehicleCopy(locale,'close')} onClick={close}><X size={22}/></button></div>{children}</div></dialog>;
}

export function useVehicleGarage(accountKey:string, eligible:boolean) {
  const [state,setState]=useState<{account:string;garage:VehicleGarage|null}>({account:'',garage:null});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const account=useRef(accountKey); account.current=accountKey;
  const sequence=useRef(0);
  const controller=useRef<AbortController|null>(null);
  const load=useCallback(async()=>{
    const id=++sequence.current; controller.current?.abort(); const abort=new AbortController();controller.current=abort;
    if(!eligible){setState({account:accountKey,garage:null});setBusy(false);setError('');return;}
    setBusy(true);setError('');
    try{const garage=await api<VehicleGarage>('vehicles','GET',undefined,{signal:abort.signal});if(account.current===accountKey&&id===sequence.current)setState({account:accountKey,garage});}
    catch(e){if(!abort.signal.aborted&&account.current===accountKey&&id===sequence.current)setError(e instanceof ApiError?e.code:'connectionError');}
    finally{if(account.current===accountKey&&id===sequence.current)setBusy(false);}
  },[accountKey,eligible]);
  useEffect(()=>{void load();return()=>{++sequence.current;controller.current?.abort();};},[load]);
  const select=useCallback(async(vehicleId:string|null,city:string|null)=>{
    const id=++sequence.current;controller.current?.abort();const abort=new AbortController();controller.current=abort;setBusy(true);setError('');
    try{const next=await api<{activeVehicleId:string|null;city:string|null}>('vehicle-context','POST',{vehicleId,city:city||null},{signal:abort.signal});if(account.current===accountKey&&id===sequence.current)setState(previous=>previous.garage?{account:accountKey,garage:{...previous.garage,...next}}:previous);}
    catch(e){if(!abort.signal.aborted&&account.current===accountKey&&id===sequence.current){setError(e instanceof ApiError?e.code:'connectionError');throw e;}}
    finally{if(account.current===accountKey&&id===sequence.current)setBusy(false);}
  },[accountKey]);
  const garage=state.account===accountKey?state.garage:null;
  return {garage,busy,error,load,select,activeVehicle:garage?.vehicles.find(v=>v.id===garage.activeVehicleId)??null};
}

const fields=['make','model','year','engine','body','transmission','trim'] as const;
type DetailField=typeof fields[number];
type FieldValues=Record<DetailField,string>;
type FieldEdits=Partial<Record<DetailField,'manual'|'unknown'|'source'>>;
const values=(details:VehicleDetails):FieldValues=>Object.fromEntries(fields.map(key=>[key,String(details[key]??'')])) as FieldValues;
export function VehicleFacts({vehicle,locale,showVin=true}:{vehicle:Pick<Vehicle,'vin'|'nickname'|'details'|'resolution'|'version'>;locale:Locale;showVin?:boolean}) {
  const v=(key:VehicleCopyKey)=>vehicleCopy(locale,key);const[copied,setCopied]=useState(false);const[failed,setFailed]=useState(false);
  return <div className="vehicle-facts">{showVin&&<div className="private-vin"><span>{v('privateVin')}</span><div><bdi dir="ltr" className="vin-value">{vehicle.vin}</bdi><button type="button" className="icon-button" aria-label={v('copyVin')} onClick={async()=>{try{await navigator.clipboard.writeText(vehicle.vin);setCopied(true);setFailed(false);}catch{setFailed(true);}}}>{copied?<Check size={20}/>:<Copy size={20}/>}</button></div>{(copied||failed)&&<small role="status">{v(failed?'copyFailed':'copied')}</small>}</div>}<dl className="vin-facts-grid">{fields.map(key=><div key={key}><dt>{v(key)}</dt><dd>{vehicle.details[key]||v('unavailableValue')}{(vehicle.details[key]||vehicle.resolution.fieldSources[key]==='manual_unknown')&&<small>{v(vehicle.resolution.fieldSources[key]==='manual_unknown'?'manualUnknown':vehicle.resolution.fieldSources[key]==='manual'?'manual':'sourceData')}</small>}</dd></div>)}</dl><p className="vin-secondary">{v('version')}: <bdi>{vehicle.version}</bdi> · {v('verifiedAt')}: {formatDate(vehicle.resolution.checkedAt,locale)}</p></div>;
}

export default function VehicleWorkspace({locale,garage,busy:outerBusy,initialAdd=false,onClose,onRefresh,onSelect}:{locale:Locale;garage:VehicleGarage;busy:boolean;initialAdd?:boolean;onClose:()=>void;onRefresh:()=>Promise<void>;onSelect:(id:string|null,city:string|null)=>Promise<void>}) {
  const v=(key:VehicleCopyKey)=>vehicleCopy(locale,key);
  const b=(key:BuyerCopyKey)=>buyerCopy(locale,key);
  const[mode,setMode]=useState<'list'|'form'|'detail'|'delete'>(initialAdd?'form':'list');
  const[current,setCurrent]=useState<Vehicle|null>(null); const[vin,setVin]=useState(''); const[nickname,setNickname]=useState('');
  const[resolution,setResolution]=useState<VehicleResolution|null>(null);const[details,setDetails]=useState<FieldValues>(values({}));
  const[fieldEdits,setFieldEdits]=useState<FieldEdits>({});const[sourceCache,setSourceCache]=useState<{vin:string;resolution:VehicleResolution}|null>(null);const[restoringField,setRestoringField]=useState<DetailField|null>(null);
  const[busy,setBusy]=useState(false);const[error,setError]=useState('');const[duplicate,setDuplicate]=useState<string|null>(null);
  const[resolvedVin,setResolvedVin]=useState('');const[notice,setNotice]=useState('');const operation=useRef(0);
  useEffect(()=>()=>{++operation.current;},[]);
  const start=(vehicle:Vehicle|null)=>{++operation.current;setCurrent(vehicle);setVin(vehicle?.vinOriginal??'');setNickname(vehicle?.nickname??'');setResolution(vehicle?.resolution??null);setResolvedVin(vehicle?.vin??'');setDetails(values(vehicle?.details??{}));setFieldEdits({});setSourceCache(null);setRestoringField(null);setError('');setDuplicate(null);setNotice('');setMode('form');};
  const normalized=vin.trim().toUpperCase();
  const resolve=async()=>{
    setError('');setDuplicate(null);if(!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalized)){setError('invalid_vin');return;}
    const existing=garage.vehicles.find(item=>item.vin===normalized&&item.id!==current?.id);if(existing){setError('VEHICLE_EXISTS');setDuplicate(existing.id);return;}
    const id=++operation.current;setBusy(true);try{
      const result=await api<{resolution:VehicleResolution}>('vehicles/resolve','POST',{vin});if(id!==operation.current)return;
      const sameVehicle=current?.vin===normalized;const next=values(result.resolution.details);
      if(sameVehicle){for(const field of fields){const priorSource=current.resolution.fieldSources[field];if(priorSource==='manual'||priorSource==='manual_unknown')next[field]=String(current.details[field]??'');if(fieldEdits[field]==='manual'||fieldEdits[field]==='unknown')next[field]=details[field];if(fieldEdits[field]==='source')next[field]=String(result.resolution.details[field]??'');}}
      else setFieldEdits({});
      setSourceCache({vin:normalized,resolution:result.resolution});setResolution(sameVehicle?current.resolution:result.resolution);setResolvedVin(normalized);setDetails(next);
      if(!nickname)setNickname([next.make,next.model].filter(Boolean).join(' '));
    }catch(e){if(id===operation.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{if(id===operation.current)setBusy(false);}
  };
  const editField=(field:DetailField,value:string)=>{setDetails(previous=>({...previous,[field]:value}));setFieldEdits(previous=>({...previous,[field]:value.trim()?'manual':'unknown'}));};
  const restoreField=async(field:DetailField)=>{
    if(busy||outerBusy||!resolution||resolvedVin!==normalized)return;
    const id=++operation.current;setBusy(true);setRestoringField(field);setError('');
    try{const source=sourceCache?.vin===normalized?sourceCache.resolution:(await api<{resolution:VehicleResolution}>('vehicles/resolve','POST',{vin})).resolution;if(id!==operation.current)return;if(source.status==='unavailable')throw new ApiError('VEHICLE_SOURCE_UNAVAILABLE');
      setSourceCache({vin:normalized,resolution:source});setDetails(previous=>({...previous,[field]:String(source.details[field]??'')}));setFieldEdits(previous=>({...previous,[field]:'source'}));
    }catch(e){if(id===operation.current)setError(e instanceof ApiError?e.code:'connectionError');}finally{if(id===operation.current){setBusy(false);setRestoringField(null);}}
  };
  const save=async()=>{
    if(!resolution||resolvedVin!==normalized||busy)return;setBusy(true);setError('');const id=++operation.current;
    const manualDetails:Record<string,string|number|null>={};const sourceFields:DetailField[]=[];
    for(const field of fields){const edit=fieldEdits[field];if(edit==='source'){if(current)sourceFields.push(field);continue;}if(edit==='manual'||edit==='unknown'){const raw=details[field].trim();manualDetails[field]=raw?(field==='year'?Number(raw):raw):null;}}
    try{const result=await api<{vehicle:Vehicle}>(current?`vehicles/${current.id}`:'vehicles',current?'PATCH':'POST',{vin,nickname:nickname.trim()||[details.make,details.model].filter(Boolean).join(' ')||`VIN · ${normalized.slice(-4)}`,manualDetails,...(current?{expectedVersion:current.version,...(sourceFields.length?{sourceFields}:{})}:{})});if(id!==operation.current)return;await onRefresh();if(id!==operation.current)return;setCurrent(result.vehicle);setMode('detail');setNotice(b('savedReady'));}
    catch(e){if(id===operation.current){setError(e instanceof ApiError?e.code:'connectionError');if(e instanceof ApiError&&e.code==='VEHICLE_EXISTS')setDuplicate((e.details as {vehicleId?:string})?.vehicleId??null);}}finally{if(id===operation.current)setBusy(false);}
  };
  const remove=async()=>{if(!current)return;setBusy(true);setError('');try{await api(`vehicles/${current.id}`,'DELETE',{expectedVersion:current.version});await onRefresh();setMode('list');setCurrent(null);}catch(e){setError(e instanceof ApiError?e.code:'connectionError');}finally{setBusy(false);}};
  const hasFieldEdits=Object.keys(fieldEdits).length>0;
  const hasManualDetails=hasFieldEdits||fields.some(field=>['manual','manual_unknown'].includes(resolution?.fieldSources[field]??''));
  const statusHint=resolution&&resolution.status!=='resolved'?`${resolution.status}Hint` as VehicleCopyKey:null;
  return <VehicleDialog locale={locale} title={v(mode==='list'?'garage':mode==='delete'?'deleteTitle':mode==='detail'?'detail':current?'edit':'add')} close={()=>{if(!busy&&!outerBusy)onClose();}} wide>
    <p className="vin-demo-note">{v('demoNotice')}</p>
    {error&&<div className="error-box" role="alert">{error==='VEHICLE_EXISTS'?v('duplicate'):vehicleError(locale,error)}{duplicate&&<button onClick={()=>{const existing=garage.vehicles.find(item=>item.id===duplicate);if(existing){setCurrent(existing);setMode('detail');setError('');}}}>{v('openExisting')}</button>}</div>}
    {notice&&<div className="notice" role="status">{notice}</div>}
    {mode==='list'&&<><div className="vin-garage-list">{garage.vehicles.map(vehicle=><article className={`vin-garage-card ${vehicle.id===garage.activeVehicleId?'active':''}`} key={vehicle.id}><CarFront size={27}/><div><h3>{vehicle.nickname}</h3><p>{[vehicle.details.make,vehicle.details.model,vehicle.details.year].filter(Boolean).join(' · ')||v('unavailableValue')}</p><bdi dir="ltr" className="vin-mask">VIN · •••• {vehicle.vinLast4}</bdi><small className={`vin-status ${vehicle.resolution.status}`}>{v(vehicle.resolution.status)}</small></div><div className="vin-card-actions"><button className="secondary-button" disabled={busy||outerBusy||vehicle.id===garage.activeVehicleId} onClick={async()=>{try{await onSelect(vehicle.id,garage.city);onClose();}catch(e){setError(e instanceof ApiError?e.code:'connectionError');}}}>{vehicle.id===garage.activeVehicleId?v('selected'):b('searchThisVehicle')}</button><button className="text-button" onClick={()=>{setCurrent(vehicle);setMode('detail');setError('');}}>{v('detail')}</button></div></article>)}</div>{!garage.vehicles.length&&<div className="vin-empty"><CarFront size={38}/><h3>{v('noVehicles')}</h3><p>{v('noVehiclesHint')}</p></div>}<button className="primary-button" disabled={busy||outerBusy} onClick={()=>start(null)}><Plus size={18}/>{v('add')}</button></>}
    {mode==='detail'&&current&&<><h3>{current.nickname}</h3><div className={`vin-status ${current.resolution.status}`}>{v(current.resolution.status)}</div><button className="primary-button" disabled={busy||outerBusy} onClick={async()=>{try{await onSelect(current.id,garage.city);onClose();}catch(e){setError(e instanceof ApiError?e.code:'connectionError');}}}><CarFront size={18}/>{b('searchThisVehicle')}</button><VehicleFacts vehicle={current} locale={locale}/><p className="vin-secondary">{v('detailsPrivate')}</p><div className="vin-actions"><button className="secondary-button" onClick={()=>start(current)}><Pencil size={18}/>{v('edit')}</button><button className="text-button vin-danger" onClick={()=>setMode('delete')}><Trash2 size={18}/>{v('delete')}</button><button className="text-button" onClick={()=>setMode('list')}>{v('back')}</button></div></>}
    {mode==='delete'&&current&&<><p className="modal-description">{current.nickname} · <bdi dir="ltr">•••• {current.vinLast4}</bdi></p><p>{v('deleteHint')}</p><div className="vin-actions"><button className="primary-button vin-delete-button" disabled={busy} onClick={()=>void remove()}>{v(busy?'actionBusy':'deleteConfirm')}</button><button className="secondary-button" disabled={busy} onClick={()=>setMode('detail')}>{v('cancel')}</button></div></>}
    {mode==='form'&&<form onSubmit={e=>{e.preventDefault();void (resolution&&resolvedVin===normalized?save():resolve());}} className="vin-form">
      <label className="field-label">{v('vin')}<input autoFocus dir="ltr" autoComplete="off" spellCheck={false} value={vin} maxLength={48} onChange={e=>{setVin(e.target.value);setResolution(null);setSourceCache(null);setError('');setDuplicate(null);}} disabled={busy} aria-describedby="vin-format-hint" required/><small id="vin-format-hint">{v('vinHint')}</small></label>
      {vin&&normalized!==vin&&<p className="vin-secondary">{v('normalized')}: <bdi dir="ltr">{normalized}</bdi></p>}
      {!current&&!resolution&&garage.demoScenarios.length>0&&<details className="vin-scenarios"><summary>{v('demoExamples')}</summary>{garage.demoScenarios.map((scenario,i)=><button type="button" key={scenario.vin} disabled={busy} onClick={()=>{setVin(scenario.vin);setNickname('');setError('');}}><bdi dir="ltr">{scenario.vin}</bdi><span>{v(scenario.status)} · {i+1}</span></button>)}</details>}
      {!resolution&&<button className="primary-button" type="submit" disabled={busy||!vin.trim()}>{v(busy?'resolving':'resolve')}</button>}
      {resolution&&<>
        <div className={`vin-resolution vin-resolution-compact ${resolution.status}`} role="status"><strong>{v(hasFieldEdits?'detailsPending':resolution.status)}</strong>{!hasFieldEdits&&statusHint&&<p>{v(statusHint)}</p>}</div>
        <div className="vin-compact-summary"><CarFront size={29}/><div><h3>{[details.make,details.model,details.year].filter(Boolean).join(' · ')||v('detailsTitle')}</h3><p>{[details.engine,details.trim].filter(Boolean).join(' · ')||v('unavailableValue')}</p><small>{v('source')}: {v(hasManualDetails?'mixedDetails':'sourceData')} · <bdi>{resolution.dataVersion}</bdi></small></div></div>
        <label className="field-label">{v('nickname')}<input value={nickname} onChange={e=>setNickname(e.target.value)} placeholder={v('nicknameHint')} maxLength={80} disabled={busy}/></label>
        <p className="vin-secondary">{b('saveHint')}</p>
        <button className="primary-button" type="submit" disabled={busy||outerBusy}>{v(busy?'actionBusy':resolution.status==='resolved'?'save':'saveUnknown')}</button>
        <details className="vin-corrections" open={Boolean(current)}><summary>{b('editDetails')}</summary><p className="vin-secondary">{v('editManualHint')} {v('restoreSourceHint')}</p><div className="vin-form-grid">{fields.map(field=>{
          const edit=fieldEdits[field];const originalSource=resolution.fieldSources[field];
          const provenance:VehicleCopyKey=edit==='unknown'?'unknownPending':edit==='manual'?'manualPending':edit==='source'?'sourcePending':originalSource==='manual_unknown'?'manualUnknown':originalSource==='manual'?'manual':details[field]?'sourceData':'unavailableValue';
          return <div className="vin-field-editor" key={field}><label className="field-label">{v(field)}<input type={field==='year'?'number':'text'} min={field==='year'?1886:undefined} max={field==='year'?new Date().getFullYear()+2:undefined} value={details[field]} maxLength={100} disabled={busy} onChange={event=>editField(field,event.target.value)}/><small>{v(provenance)}</small></label><div className="vin-field-actions"><button className="text-button" type="button" disabled={busy||outerBusy} aria-label={`${v('clearField')}: ${v(field)}`} onClick={()=>editField(field,'')}>{v('clearField')}</button><button className="text-button" type="button" disabled={busy||outerBusy} aria-label={`${v('restoreField')}: ${v(field)}`} onClick={()=>void restoreField(field)}>{v('restoreField')}</button></div>{restoringField===field&&<p className="vin-field-source" role="status">{v('sourceLoading')}</p>}{edit==='source'&&sourceCache?.vin===normalized&&!sourceCache.resolution.details[field]&&<p className="vin-field-source">{v('sourceMissing')}</p>}</div>;
        })}</div>{current&&<p className="notice compact">{v('detailsChanged')}</p>}</details>
      </>}
      <button className="text-button" type="button" disabled={busy||outerBusy} onClick={()=>{setMode('list');setError('');}}>{v('back')}</button>
    </form>}
  </VehicleDialog>;
}
