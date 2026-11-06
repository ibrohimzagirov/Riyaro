'use client';

import {PASSWORD_MIN_LENGTH} from '@/lib/account-input';
import {useId,useRef,useState,type FormEvent} from 'react';
import {CircleHelp,LogIn} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import type {WorkspaceState} from '@/lib/workspace-types';
import {loginCopy} from '@/lib/login-copy';
import {api,ApiError} from './client-api';
import './Workspaces.css';

export default function LoginWorkspace({locale,onComplete,onRegister,onCancel}:{locale:Locale;onComplete:(state:WorkspaceState)=>Promise<void>|void;onRegister:()=>void;onCancel:()=>void}){
 const prefix=useId(),pending=useRef(false),passwordInput=useRef<HTMLInputElement>(null);
 const [contact,setContact]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const c=(key:Parameters<typeof loginCopy>[1])=>loginCopy(locale,key);
 async function submit(event:FormEvent){
  event.preventDefault();if(pending.current)return;pending.current=true;setBusy(true);setError('');
  try{const state=await api<WorkspaceState>('auth/login','POST',{loginContact:contact.trim(),password});setPassword('');await onComplete(state);}
  catch(caught){setError(caught instanceof ApiError?caught.code:'connectionError');requestAnimationFrame(()=>passwordInput.current?.focus());}
  finally{pending.current=false;setBusy(false);}
 }
 return <section className="content-width workspaces-page" aria-label={c('title')}>
  <div className="workspaces-heading"><div><span className="workspace-kicker"><LogIn size={16}/>{c('title')}</span><h1>{c('title')}</h1><p>{c('subtitle')}</p></div><button className="text-button" disabled={busy} onClick={onCancel}>{c('cancel')}</button></div>
  <div className="workspace-demo"><CircleHelp size={20}/><div><strong>{c('local')}</strong><p>{c('localHint')}</p></div></div>
  <form className="workspace-form" onSubmit={submit} aria-busy={busy}>
   <div className="workspace-form-grid">
    <label className="workspace-field" htmlFor={`${prefix}-contact`}>{c('contact')}<input id={`${prefix}-contact`} autoComplete="username" aria-describedby={`${prefix}-contact-hint`} maxLength={254} value={contact} required disabled={busy} dir="ltr" onChange={event=>{setContact(event.target.value);setError('');}}/><small id={`${prefix}-contact-hint`}>{c('contactHint')}</small></label>
    <label className="workspace-field" htmlFor={`${prefix}-password`}>{c('password')}<input id={`${prefix}-password`} ref={passwordInput} type="password" autoComplete="current-password" minLength={PASSWORD_MIN_LENGTH} maxLength={128} value={password} required disabled={busy} aria-describedby={`${prefix}-password-hint`} onChange={event=>{setPassword(event.target.value);setError('');}}/><small id={`${prefix}-password-hint`}>{c('passwordHint')}</small></label>
   </div>
   {error&&<div className="error-box workspace-error" role="alert">{c(error==='LOGIN_RATE_LIMIT'?'rate':['INVALID_CREDENTIALS','INVALID_PASSWORD','INVALID_INPUT'].includes(error)?'invalid':'connection')}</div>}
   <div className="workspace-actions"><button className="primary-button" type="submit" disabled={busy}>{busy?<span className="spinner small"/>:<LogIn size={18}/>} {c(busy?'busy':'submit')}</button><button className="secondary-button" type="button" disabled={busy} onClick={onRegister}>{c('register')}</button></div>
   <p className="workspace-inline-hint">{c('recovery')}</p>
  </form>
 </section>;
}
