'use client';

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, ClipboardCheck, Clock3, History, LockKeyhole, Search, Send, Settings2, ShieldCheck, Store, UserRound, UsersRound, Wrench } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { formatDate } from '@/lib/format';
import type { OrganizationEvent, OrganizationProfile, OrganizationStatus, WorkspaceState } from '@/lib/workspace-types';
import { workspaceCopy, workspaceError, type WorkspaceCopyKey } from '@/lib/workspace-copy';
import { api, ApiError, type FieldError } from './client-api';
import './Workspaces.css';

function eventLabel(locale:Locale,event:OrganizationEvent){
  const labels:Record<string,WorkspaceCopyKey>={organization_created:'created',organization_saved:'updated',organization_submitted:'reviewSubmitted',organization_reviewed:'reviewed'};
  return workspaceCopy(locale,labels[event.action]??'updated');
}
function OrganizationHistory({organization,locale}:{organization:OrganizationProfile;locale:Locale}){
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);
  return <section className="workspace-panel"><h2><History size={18}/> {c('history')}</h2>{organization.history.length?<ol className="workspace-history">{[...organization.history].reverse().map(event=><li key={event.id}><strong>{eventLabel(locale,event)}</strong><small>{event.actorName} · <time dateTime={event.createdAt}>{formatDate(event.createdAt,locale)}</time></small><small>{c(event.toStatus)}</small>{event.reason&&<p dir="auto">{event.reason}</p>}</li>)}</ol>:<p>{c('noHistory')}</p>}</section>;
}
function ProfileDetails({organization,locale}:{organization:OrganizationProfile;locale:Locale}){
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);
  return <dl className="workspace-static-details"><div><dt>{c('organizationName')}</dt><dd dir="auto">{organization.name}</dd></div><div><dt>{c('city')}</dt><dd>{['Riyadh','Jeddah','Dammam'].includes(organization.city)?c(organization.city as 'Riyadh'|'Jeddah'|'Dammam'):organization.city}</dd></div><div><dt>{c('workPhone')}</dt><dd><bdi>{organization.workPhone}</bdi></dd></div>{organization.description&&<div><dt>{c('description')}</dt><dd dir="auto">{organization.description}</dd></div>}</dl>;
}

export default function OrganizationWorkspace({locale,organizationId,onChanged,onBrowseParts,onBackToPersonal,onOpenStore}:{
  locale:Locale;organizationId?:string;onChanged:()=>Promise<void>|void;onBrowseParts:()=>void;onBackToPersonal:()=>void;onOpenStore?:()=>void;
}) {
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);const prefix=useId();
  const [organization,setOrganization]=useState<OrganizationProfile|null>(null);
  const [permissions,setPermissions]=useState<string[]>([]);
  const [values,setValues]=useState({name:'',city:'',workPhone:'',description:''});
  const [loading,setLoading]=useState(true);const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');const [fields,setFields]=useState<FieldError[]>([]);const [notice,setNotice]=useState<WorkspaceCopyKey|null>(null);
  const [latest,setLatest]=useState<OrganizationProfile|null>(null);const formRef=useRef<HTMLFormElement>(null);const sending=useRef(false);
  const applyProfile=useCallback((profile:OrganizationProfile,keepDraft=false)=>{setOrganization(profile);if(keepDraft)setLatest(profile);else{setValues({name:profile.name,city:profile.city,workPhone:profile.workPhone,description:profile.description});setLatest(null);}},[]);
  const load=useCallback(async(keepDraft=false,signal?:AbortSignal)=>{
    setLoading(true);setError('');
    try{const [result,state]=await Promise.all([api<{organization:OrganizationProfile}>('workspaces/organization','GET',undefined,{signal}),api<WorkspaceState>('workspaces','GET',undefined,{signal})]);if(signal?.aborted)return;if(organizationId&&result.organization.id!==organizationId)throw new ApiError('WORKSPACE_ACCESS_REVOKED');applyProfile(result.organization,keepDraft);setPermissions(state.active.permissions);}
    catch(caught){if(!signal?.aborted)setError(caught instanceof ApiError?caught.code:'connectionError');}
    finally{if(!signal?.aborted)setLoading(false);}
  },[organizationId,applyProfile]);
  useEffect(()=>{const controller=new AbortController();void load(false,controller.signal);return()=>controller.abort();},[load]);
  const canManage=permissions.includes('organization.manage');const editable=canManage&&organization?.status!=='in_review';
  const issue=(field:string)=>fields.some(row=>row.field===field);
  const fieldMessage=(field:string)=>c(field==='workPhone'?'invalidPhone':field==='city'?'invalidCity':field==='description'?'invalid':'invalidName');
  const setField=(field:keyof typeof values,value:string)=>{setValues(current=>({...current,[field]:value}));setFields(current=>current.filter(row=>row.field!==field));setNotice(null);};
  async function save(event:FormEvent){
    event.preventDefault();if(!organization||sending.current)return;sending.current=true;setBusy(true);setError('');setFields([]);setNotice(null);
    try{const result=await api<{organization:OrganizationProfile}>('workspaces/organization','PATCH',{expectedVersion:organization.version,...values});applyProfile(result.organization);setNotice('saved');await onChanged();}
    catch(caught){const failure=caught instanceof ApiError?caught:new ApiError('connectionError');setError(failure.code);setFields(failure.fields);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());}
    finally{sending.current=false;setBusy(false);}
  }
  async function submit(){
    if(!organization||sending.current)return;sending.current=true;setBusy(true);setError('');setFields([]);setNotice(null);
    try{const result=await api<{organization:OrganizationProfile}>('workspaces/organization/submit','POST',{expectedVersion:organization.version});applyProfile(result.organization);setNotice('submitted');await onChanged();}
    catch(caught){setError(caught instanceof ApiError?caught.code:'connectionError');}
    finally{sending.current=false;setBusy(false);}
  }
  const unsaved=Boolean(organization&&(['name','city','workPhone','description'] as const).some(field=>values[field]!==organization[field]));
  if(loading&&!organization)return <section className="content-width workspaces-page"><div className="loading-state" role="status"><span className="spinner"/>{c('loading')}</div></section>;
  if(!organization)return <section className="content-width workspaces-page"><div className="error-box" role="alert">{workspaceError(locale,error)}<button className="secondary-button" onClick={()=>void load()}>{c('retry')}</button></div><button className="text-button" onClick={onBackToPersonal}>{c('personalLink')}</button></section>;
  const workshop=organization.activities.includes('workshop');const Icon=workshop?Wrench:Store;
  return <section className="content-width workspaces-page">
    <div className="workspaces-heading"><div><span className="workspace-kicker"><Icon size={17}/>{c(workshop?'workshopTitle':'storeTitle')}</span><h1 dir="auto">{organization.name}</h1><p>{c(workshop?'workshopIntro':'storeIntro')}</p></div><span className={`workspace-status ${organization.status}`}><Clock3 size={14}/>{c(organization.status)}</span></div>
    <div className="workspace-grid"><div>
      <form className="workspace-form" noValidate ref={formRef} onSubmit={save} aria-busy={busy||loading}><h2><Settings2 size={19}/> {c('settings')}</h2>
        {organization.status==='in_review'&&<p className="notice">{c('pendingHint')}</p>}
        {organization.status==='suspended'&&<p className="notice">{c('suspendedHint')}</p>}
        {organization.status==='active'&&canManage&&<p className="notice">{c('activeEditHint')}</p>}
        {!canManage&&<p className="notice">{c('permissionHint')}</p>}
        <div className="workspace-form-grid">{(['name','city','workPhone','description'] as const).map(field=>{
          const shared={id:`${prefix}-${field}`,disabled:!editable||busy||loading,'aria-invalid':issue(field),'aria-describedby':issue(field)?`${prefix}-${field}-error`:undefined};
          return <label className={`workspace-field ${field==='name'||field==='description'?'wide':''}`} key={field} htmlFor={`${prefix}-${field}`}>{c(field==='name'?'organizationName':field)}
            {field==='description'?<textarea {...shared} maxLength={1200} value={values.description} dir="auto" onChange={event=>setField(field,event.target.value)}/>
              :field==='city'?<select {...shared} value={values.city} onChange={event=>setField(field,event.target.value)}><option value="">{c('chooseCity')}</option>{Array.from(new Set(['Riyadh','Jeddah','Dammam',...(values.city?[values.city]:[])])).map(city=><option value={city} key={city}>{['Riyadh','Jeddah','Dammam'].includes(city)?c(city as 'Riyadh'|'Jeddah'|'Dammam'):city}</option>)}</select>
              :<input {...shared} type={field==='workPhone'?'tel':'text'} maxLength={field==='name'?120:40} value={values[field]} dir={field==='workPhone'?'ltr':'auto'} onChange={event=>setField(field,event.target.value)}/>}
            {issue(field)&&<small className="workspace-field-error" id={`${prefix}-${field}-error`}>{fieldMessage(field)}</small>}
          </label>;
        })}</div>
        <div className="workspace-private-note"><LockKeyhole size={18}/><p>{c('privateHint')}</p></div>
        {error&&<div className="error-box workspace-error" role="alert">{workspaceError(locale,error)}<button type="button" disabled={busy||loading} onClick={()=>void load(true)}>{c('refresh')}</button></div>}
        {latest&&<section className="workspace-latest" aria-label={c('latestSaved')}><h3>{c('latestSaved')}</h3><ProfileDetails organization={latest} locale={locale}/><p className="workspace-inline-hint">{c('draftPreserved')}</p></section>}
        {notice&&<p className="workspace-success" role="status"><CheckCircle2 size={18}/>{c(notice)}</p>}
        {canManage&&<div className="workspace-actions">{editable&&<button type="submit" className="primary-button" disabled={busy||loading||!unsaved}><CheckCircle2 size={18}/>{c(busy?'creating':'save')}</button>}{['draft','changes_requested'].includes(organization.status)&&<button type="button" className="secondary-button" disabled={busy||loading||unsaved} onClick={()=>void submit()}><Send size={17}/>{c('submit')}</button>}</div>}
        {unsaved&&canManage&&<p className="workspace-inline-hint">{c('saveBeforeReview')}</p>}
        <p className="workspace-inline-hint">{c('reviewHint')}</p>
      </form>
    </div><aside className="workspace-aside">
      <section className="workspace-panel"><h2><Search size={18}/> {c('findParts')}</h2><p>{c('generalSearchHint')}</p><div className="workspace-actions"><button className="primary-button" disabled={busy} onClick={onBrowseParts}><Search size={17}/>{c('findParts')}</button><button className="text-button" disabled={busy} onClick={onBackToPersonal}><UserRound size={16}/> {c('personalLink')}</button>{!workshop&&onOpenStore&&<button className="secondary-button" disabled={busy} onClick={onOpenStore}>{c('storeLink')}</button>}</div></section>
      {workshop&&<section className="workspace-panel workspace-future"><h2><UsersRound size={19}/>{c('nextStage')}</h2><p>{c('crmNext')}</p><p>{c('procurementNext')}</p></section>}
      <OrganizationHistory organization={organization} locale={locale}/>
    </aside></div>
  </section>;
}

function OrganizationReviewCard({organization,locale,onSaved}:{organization:OrganizationProfile;locale:Locale;onSaved:(organization:OrganizationProfile)=>void}){
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);const prefix=useId();const [reason,setReason]=useState('');
  const defaultStatus=organization.status==='active'?'suspended':'active';
  const [status,setStatus]=useState<'active'|'changes_requested'|'suspended'>(defaultStatus);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [fields,setFields]=useState<FieldError[]>([]);const [saved,setSaved]=useState(false);const sending=useRef(false);
  useEffect(()=>setStatus(organization.status==='active'?'suspended':'active'),[organization.status]);
  const reviewable=['in_review','active','suspended'].includes(organization.status);
  const options:('active'|'changes_requested'|'suspended')[]=organization.status==='active'?['suspended']:['active','changes_requested'];
  async function submit(event:FormEvent){event.preventDefault();if(sending.current)return;sending.current=true;setBusy(true);setError('');setFields([]);setSaved(false);
    try{const result=await api<{organization:OrganizationProfile}>(`workspaces/reviews/${encodeURIComponent(organization.id)}`,'POST',{expectedVersion:organization.version,status,reason:reason.trim()});onSaved(result.organization);setReason('');setSaved(true);}
    catch(caught){const failure=caught instanceof ApiError?caught:new ApiError('connectionError');setError(failure.code);setFields(failure.fields);}
    finally{sending.current=false;setBusy(false);}
  }
  return <article className="workspace-review-card"><div className="workspace-review-top"><div><h2 dir="auto">{organization.name}</h2><p>{organization.activities.map(activity=>c(activity)).join(' · ')}</p></div><span className={`workspace-status ${organization.status}`}>{c(organization.status)}</span></div><ProfileDetails organization={organization} locale={locale}/>
    {reviewable&&<form noValidate onSubmit={submit} aria-busy={busy}><div className="workspace-form-grid"><label className="workspace-field" htmlFor={`${prefix}-decision`}>{c('decision')}<select id={`${prefix}-decision`} value={status} disabled={busy} onChange={event=>setStatus(event.target.value as typeof status)}>{options.map(value=><option key={value} value={value}>{c(value==='active'?'approve':value==='changes_requested'?'changes':'suspend')}</option>)}</select></label><label className="workspace-field wide" htmlFor={`${prefix}-reason`}>{c('reason')}<textarea id={`${prefix}-reason`} value={reason} maxLength={1000} required disabled={busy} dir="auto" aria-invalid={fields.some(field=>field.field==='reason')} aria-describedby={`${prefix}-reason-hint`} onChange={event=>{setReason(event.target.value);setFields([]);setSaved(false);}}/><small id={`${prefix}-reason-hint`} className={fields.some(field=>field.field==='reason')?'workspace-field-error':''}>{c(fields.some(field=>field.field==='reason')?'required':'reasonHint')}</small></label></div>{error&&<p className="error-box workspace-error" role="alert">{workspaceError(locale,error)}</p>}<div className="workspace-actions"><button type="submit" className="primary-button" disabled={busy}><ClipboardCheck size={18}/>{c(busy?'creating':'saveDecision')}</button></div></form>}
    {saved&&<p className="workspace-success" role="status"><CheckCircle2 size={18}/>{c('decisionSaved')}</p>}
    {organization.history.length>0&&<details className="workspace-review-history"><summary>{c('history')}</summary><OrganizationHistory organization={organization} locale={locale}/></details>}
  </article>;
}
export function OperatorReviewWorkspace({locale,onChanged}:{locale:Locale;onChanged?:()=>Promise<void>|void}){
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);const [organizations,setOrganizations]=useState<OrganizationProfile[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
  const load=useCallback(async(signal?:AbortSignal)=>{setLoading(true);setError('');try{const result=await api<{organizations:OrganizationProfile[]}>('workspaces/reviews','GET',undefined,{signal});if(!signal?.aborted)setOrganizations(result.organizations);}catch(caught){if(!signal?.aborted)setError(caught instanceof ApiError?caught.code:'connectionError');}finally{if(!signal?.aborted)setLoading(false);}},[]);
  useEffect(()=>{const controller=new AbortController();void load(controller.signal);return()=>controller.abort();},[load]);
  function saved(organization:OrganizationProfile){setOrganizations(rows=>rows.map(row=>row.id===organization.id?organization:row));void onChanged?.();}
  return <section className="content-width workspaces-page"><div className="workspaces-heading"><div><span className="workspace-kicker"><ShieldCheck size={17}/>{c('operator')}</span><h1>{c('reviews')}</h1><p>{c('reviewsIntro')}</p></div><button className="secondary-button" disabled={loading} onClick={()=>void load()}>{c('refresh')}</button></div>{error&&<p className="error-box workspace-error" role="alert">{workspaceError(locale,error)}</p>}{loading&&!organizations.length?<div className="loading-state" role="status"><span className="spinner"/>{c('loading')}</div>:organizations.length?<div className="workspace-review-list">{organizations.map(organization=><OrganizationReviewCard organization={organization} locale={locale} key={organization.id} onSaved={saved}/>)}</div>:!error&&<div className="empty-state"><ClipboardCheck size={30}/><h2>{c('noReviews')}</h2></div>}</section>;
}
