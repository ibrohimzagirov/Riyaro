'use client';

import { PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, registrationPhone } from '@/lib/account-input';
import { useId, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CarFront, CheckCircle2, CircleHelp, LockKeyhole, Plus, ShieldCheck, Store, UserRound, Wrench } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { Participant, Workspace, WorkspaceState } from '@/lib/workspace-types';
import { workspaceCopy, workspaceError, type WorkspaceCopyKey } from '@/lib/workspace-copy';
import { api, ApiError, type FieldError } from './client-api';
import './Workspaces.css';
import {loginCopy} from '@/lib/login-copy';
import {firstBranchText} from './BranchLabel';
import LocationEditor, { emptyLocationDraft } from './LocationEditor';
import { parseMapPoint, normalizeLocationDigits } from '@/lib/navigation-links';
import { locationCopy } from '@/lib/location-copy';

export function workspaceLabel(locale:Locale, workspace:Workspace):string {
  return workspace.kind==='personal'||workspace.kind==='operator'
    ? workspaceCopy(locale,workspace.kind)
    : `${workspaceCopy(locale,workspace.kind==='store'?'storeMode':'workshopMode')} · ${workspace.name}`;
}

export function WorkspaceSelector({locale,state,busy=false,onSelect,onCreateOrganization}:{
  locale:Locale;state:WorkspaceState;busy?:boolean;onSelect:(workspaceKey:string)=>void;onCreateOrganization:()=>void;
}) {
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);
  return <section className="workspace-selector" aria-label={c('modes')}>
    <h3>{c('modes')}</h3>
    {state.active.accessLost&&<p className="error-box" role="alert">{c('noAccess')}</p>}
    <div className="workspace-options">{state.workspaces.map(workspace=>{
      const Icon=workspace.kind==='personal'?UserRound:workspace.kind==='operator'?ShieldCheck:workspace.kind==='store'?Store:Wrench;
      return <button key={workspace.key} className="workspace-option" disabled={busy} aria-current={state.active.key===workspace.key?'true':undefined} onClick={()=>onSelect(workspace.key)}>
        <Icon size={21}/><span><strong>{workspaceLabel(locale,workspace)}</strong>{workspace.status&&<small>{c(workspace.status)}</small>}</span>{state.active.key===workspace.key&&<CheckCircle2 size={19} aria-label={c('activeMode')}/>}
      </button>;
    })}</div>
    {state.active.kind!=='operator'&&<button className="secondary-button" disabled={busy} onClick={onCreateOrganization}><Plus size={17}/>{c('addOrganization')}</button>}
    <p>{c('modeHint')}</p>
  </section>;
}

export default function RegistrationWorkspace({locale,user,initialKind,onComplete,onCancel}:{
  locale:Locale;user:{id:string;name:string}|null;initialKind?:Participant;onComplete:(state:WorkspaceState)=>Promise<void>|void;onCancel:()=>void;
}) {
  const c=(key:WorkspaceCopyKey)=>workspaceCopy(locale,key);
  const prefix=useId();
  const [participant,setParticipant]=useState<Participant|null>(user&&initialKind==='vehicle_owner'?null:initialKind??null);
  const [name,setName]=useState('');
  const [loginContact,setLoginContact]=useState('');
  const [organizationName,setOrganizationName]=useState('');
  const [city,setCity]=useState('');
  const [workPhone,setWorkPhone]=useState('');
  const [branchName,setBranchName]=useState(''),[pickupAvailable,setPickupAvailable]=useState(false);
  const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState('');
  const bc=firstBranchText[locale],lc=locationCopy(locale);
  const [location,setLocation]=useState({...emptyLocationDraft}),[branchHours,setBranchHours]=useState('');
  const branchAddress=location.address??'';
  const [fields,setFields]=useState<FieldError[]>([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const submission=useRef<{signature:string;key:string}|null>(null);
  const formRef=useRef<HTMLFormElement>(null);
  const submitting=useRef(false);
  const direction=locale==='ar'?ArrowLeft:ArrowRight;
  const Direction=direction;
  const orgRequired=participant==='store'||participant==='workshop';
  const orgKey=(field:string)=>user?field:`organization.${field}`;
  const issue=(field:string)=>fields.find(row=>row.field===field);
  function clearField(field:string){setFields(current=>current.filter(row=>row.field!==field));if(fields.length===1&&fields[0].field===field)setError('');}
  function errorMessage(field:string):string {
    if(field==='confirmation')return bc.mismatch;
    if(field==='branchName')return bc.required;
    if(field==='password')return loginCopy(locale,'registrationPasswordHint');
    if(issue(field)?.code==='CONTACT_ALREADY_USED')return c('contactUsed');
    return c(field.endsWith('workPhone')?'invalidPhone':field==='loginContact'?'invalidContact':field.endsWith('city')?'invalidCity':'invalidName');
  }
  function inputProps(field:string,hint?:string){return {id:`${prefix}-${field}`, 'aria-invalid':Boolean(issue(field)), 'aria-describedby':[hint?`${prefix}-${hint}`:'',issue(field)?`${prefix}-${field}-error`:''].filter(Boolean).join(' ')||undefined};}
  function fieldError(field:string){return issue(field)&&<small className="workspace-field-error" id={`${prefix}-${field}-error`}>{errorMessage(field)}</small>;}
  async function submit(event:FormEvent){
    event.preventDefault();
    if(!participant||submitting.current)return;
    const phone = user ? null : registrationPhone(loginContact);
    if(!user&&!phone){setError('INVALID_REGISTRATION');setFields([{field:'loginContact',code:'INVALID_PHONE'}]);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;}
    if(!user&&(password.length<PASSWORD_MIN_LENGTH||password.length>PASSWORD_MAX_LENGTH)){setError('INVALID_PASSWORD');setFields([{field:'password',code:'INVALID_PASSWORD'}]);return;}
    if(!user&&password!==confirmation){setError('PASSWORD_MISMATCH');setFields([{field:'confirmation',code:'PASSWORD_MISMATCH'}]);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;}
    if(orgRequired&&!branchName.trim()){setError('FIRST_BRANCH_REQUIRED');setFields([{field:'branchName',code:'FIRST_BRANCH_REQUIRED'}]);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;}
    const point=parseMapPoint(location.latitude,location.longitude);
    if(orgRequired&&(location.latitude.trim()||location.longitude.trim())&&!point){setError('INVALID_COORDINATES');setFields([{field:'latitude',code:'INVALID_COORDINATES'}]);requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return;}
    const branch={name:branchName.trim(),pickupAvailable,...location,address:branchAddress.trim(),latitude:point?.latitude??null,longitude:point?.longitude??null,workPhone:normalizeLocationDigits(workPhone.trim()),hours:branchHours.trim()};
    submitting.current=true;setBusy(true);setError('');setFields([]);
    const payload=user?{activity:participant,name:organizationName.trim(),city:city.trim(),workPhone:workPhone.trim(),branch}
      :{participant,name:name.trim(),loginContact:phone,password,...(orgRequired?{organization:{name:organizationName.trim(),city:city.trim(),workPhone:workPhone.trim(),branch}}:{})};
    const signature=JSON.stringify(payload);
    if(!submission.current||submission.current.signature!==signature)submission.current={signature,key:crypto.randomUUID()};
    try {
      const state=await api<WorkspaceState>(user?'workspaces':'registration','POST',{...payload,idempotencyKey:submission.current.key});
      await onComplete(state);
    } catch(caught) {
      const failure=caught instanceof ApiError?caught:new ApiError('connectionError');setError(failure.code);setFields(failure.fields);
      requestAnimationFrame(()=>formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
    } finally {submitting.current=false;setBusy(false);}
  }
  const kinds:Participant[]=user?['store','workshop']:['vehicle_owner','store','workshop'];
  return <section className="content-width workspaces-page" aria-label={c(user?'addOrganization':'register')}>
    <div className="workspaces-heading"><div><span className="workspace-kicker"><UserRound size={16}/>{c(user?'addOrganization':'register')}</span><h1>{c('chooseTitle')}</h1><p>{c(user?'existingAccount':'chooseText')}</p></div><button className="text-button" disabled={busy} onClick={onCancel}>{c('cancel')}</button></div>
    <div className="workspace-demo"><CircleHelp size={20}/><div><strong>{c('demo')}</strong><p>{c('demoHint')}</p></div></div>
    <fieldset className="workspace-kind-picker" disabled={busy}><legend>{c('selectType')}</legend><div className="workspace-kind-grid">{kinds.map(kind=>{
      const Icon=kind==='vehicle_owner'?CarFront:kind==='store'?Store:Wrench;
      return <button type="button" className="workspace-kind-card" aria-pressed={participant===kind} key={kind} onClick={()=>{setParticipant(kind);setError('');setFields([]);}}><span className="workspace-kind-icon"><Icon size={25}/></span><span><b>{kind==='vehicle_owner'?c('personal'):c(kind)}</b><small>{c(`${kind}Hint`)}</small></span>{participant===kind&&<CheckCircle2 className="workspace-kind-check" size={21}/>}</button>;
    })}</div></fieldset>
    {participant&&<form className="workspace-form" ref={formRef} noValidate onSubmit={submit} aria-busy={busy}>
      {!user&&<><h2>{c('details')}</h2><div className="workspace-form-grid">
        <label className="workspace-field" htmlFor={`${prefix}-name`}>{c('name')}<input {...inputProps('name')} autoComplete="name" maxLength={100} value={name} required disabled={busy} dir="auto" onChange={event=>{setName(event.target.value);clearField('name');}}/>{fieldError('name')}</label>
        <label className="workspace-field" htmlFor={`${prefix}-loginContact`}>{c('loginContact')}<input {...inputProps('loginContact','login-hint')} type="tel" inputMode="tel" autoComplete="tel" maxLength={40} value={loginContact} required disabled={busy} dir="ltr" onChange={event=>{setLoginContact(event.target.value);clearField('loginContact');}}/><small id={`${prefix}-login-hint`}>{c('loginHint')}</small>{fieldError('loginContact')}</label>
        <label className="workspace-field" htmlFor={`${prefix}-password`}>{loginCopy(locale,'password')}<input {...inputProps('password')} type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} maxLength={128} value={password} disabled={busy} onChange={e=>{setPassword(e.target.value);clearField('password');}}/><small>{loginCopy(locale,'registrationPasswordHint')}</small>{fieldError('password')}</label>
        <label className="workspace-field">{bc.confirm}<input {...inputProps('confirmation')} type="password" autoComplete="new-password" maxLength={128} value={confirmation} disabled={busy} onChange={e=>{setConfirmation(e.target.value);clearField('confirmation');}}/>{fieldError('confirmation')}</label>
      </div></>}
      {orgRequired&&<><h2 className={user?'':'workspace-org-subheading'}>{c('organizationDetails')}</h2><div className="workspace-form-grid">
        <label className="workspace-field wide" htmlFor={`${prefix}-${orgKey('name')}`}>{c('organizationName')}<input {...inputProps(orgKey('name'))} autoComplete="organization" maxLength={120} value={organizationName} required disabled={busy} dir="auto" onChange={event=>{setOrganizationName(event.target.value);clearField(orgKey('name'));}}/>{fieldError(orgKey('name'))}</label>
        <label className="workspace-field" htmlFor={`${prefix}-${orgKey('city')}`}>{c('city')}<select {...inputProps(orgKey('city'))} value={city} required disabled={busy} onChange={event=>{setCity(event.target.value);setLocation(current=>({...current,locationConfirmed:false}));clearField(orgKey('city'));}}><option value="">{c('chooseCity')}</option>{(['Riyadh','Jeddah','Dammam'] as const).map(value=><option key={value} value={value}>{c(value)}</option>)}</select>{fieldError(orgKey('city'))}</label>
        <label className="workspace-field" htmlFor={`${prefix}-${orgKey('workPhone')}`}>{c('workPhone')}<input {...inputProps(orgKey('workPhone'),'phone-hint')} type="tel" maxLength={30} value={workPhone} required disabled={busy} dir="ltr" onChange={event=>{setWorkPhone(event.target.value);clearField(orgKey('workPhone'));}}/><small id={`${prefix}-phone-hint`}>{c('phoneHint')} {lc.publicPhoneHint}</small>{fieldError(orgKey('workPhone'))}</label>
      </div><h2 className="workspace-org-subheading">{bc.title}</h2><div className="workspace-form-grid"><label className="workspace-field">{bc.name}<input {...inputProps('branchName')} value={branchName} required maxLength={120} disabled={busy} dir="auto" onChange={e=>{setBranchName(e.target.value);clearField('branchName');}}/>{fieldError('branchName')}</label><label className="workspace-field">{bc.address}<input value={branchAddress} maxLength={400} disabled={busy} dir="auto" onChange={e=>{setLocation(current=>({...current,address:e.target.value,locationConfirmed:false}));}}/></label><label className="workspace-field">{lc.hours}<input value={branchHours} maxLength={250} disabled={busy} dir="auto" onChange={e=>setBranchHours(e.target.value)}/></label><label className="checkbox-label wide"><input type="checkbox" checked={pickupAvailable} disabled={busy} onChange={e=>setPickupAvailable(e.target.checked)}/>{bc.pickup}</label></div><LocationEditor locale={locale} value={location} city={city} disabled={busy} invalid={error==='INVALID_COORDINATES'} onChange={next=>{setLocation(next);if(error==='INVALID_COORDINATES')setError('');clearField('latitude');}}/><p className="workspace-inline-hint">{c('ownerHint')}{user&&<> <strong>{user.name}</strong></>}</p><div className="workspace-private-note"><LockKeyhole size={18}/><p>{c('privateHint')}</p></div></>}
      {error&&<div className="error-box workspace-error" role="alert">{error==='INVALID_COORDINATES'?lc.invalidCoordinates:error==='INVALID_PASSWORD'?loginCopy(locale,'registrationPasswordHint'):error==='PASSWORD_MISMATCH'?bc.mismatch:error==='FIRST_BRANCH_REQUIRED'?bc.required:workspaceError(locale,error)}</div>}
      <div className="workspace-actions"><button className="primary-button" type="submit" disabled={busy}>{busy?<span className="spinner small"/>:<Direction size={18}/>} {c(busy?'creating':participant==='vehicle_owner'?'createPersonal':participant==='store'?'createStore':'createWorkshop')}</button></div>
    </form>}
  </section>;
}
