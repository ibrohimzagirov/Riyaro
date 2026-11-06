'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Copy, Navigation, X } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { isAppleDevice, isMapPoint, navigationLinks, type MapPoint } from '@/lib/navigation-links';
import { locationCopy } from '@/lib/location-copy';
import './Location.css';

export default function NavigatorChooser({locale,point,address,pickupAvailable,locationConfirmed}:{locale:Locale;point:MapPoint|null;address:string;pickupAvailable:boolean;locationConfirmed:boolean}) {
  const c=locationCopy(locale),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
  const [open,setOpen]=useState(false),[apple,setApple]=useState(false),[copyState,setCopyState]=useState<'copied'|'failed'|null>(null);
  const available=pickupAvailable&&locationConfirmed&&!!address.trim()&&isMapPoint(point);
  const links=available&&point?navigationLinks(point):null;
  useEffect(()=>{setApple(isAppleDevice(navigator.userAgent,navigator.platform));},[]);
  useEffect(()=>{if(open){dialog.current?.showModal();}else if(dialog.current?.open){dialog.current.close();trigger.current?.focus();}},[open]);
  async function copy(){try{await navigator.clipboard.writeText(address);setCopyState('copied');}catch{setCopyState('failed');}}
  return <div className="navigator-control">
    <button ref={trigger} className="primary-button" type="button" disabled={!available} onClick={()=>{setCopyState(null);setOpen(true);}}><Navigation size={18}/>{c.go}</button>
    {!available&&<small>{c.unavailable}</small>}
    <dialog ref={dialog} className="navigator-dialog" aria-labelledby={`${id}-title`} dir={locale==='ar'?'rtl':'ltr'} onCancel={()=>setOpen(false)} onClose={()=>{setOpen(false);trigger.current?.focus();}} onClick={event=>{if(event.target===event.currentTarget)setOpen(false);}}>
      <div className="navigator-heading"><h2 id={`${id}-title`}>{c.choose}</h2><button type="button" className="text-button" aria-label={c.close} onClick={()=>setOpen(false)}><X size={20}/></button></div>
      <p dir="auto" className="navigator-address">{address}</p><p>{c.chooserHint}</p>
      {links&&<div className="navigator-options"><a href={links.google} target="_blank" rel="noopener noreferrer">Google Maps <span aria-hidden="true">↗</span></a>{apple&&<a href={links.apple} target="_blank" rel="noopener noreferrer">Apple Maps <span aria-hidden="true">↗</span></a>}<a href={links.waze} target="_blank" rel="noopener noreferrer">Waze <span aria-hidden="true">↗</span></a><p>{c.webHint}</p><a href={links.browser} target="_blank" rel="noopener noreferrer">{c.external} <span aria-hidden="true">↗</span></a><button type="button" onClick={()=>void copy()}><Copy size={18}/>{c.copy}</button></div>}
      {copyState&&<p role="status">{copyState==='copied'?c.copied:c.copyFailed}</p>}{copyState==='failed'&&<textarea aria-label={c.copy} readOnly dir="auto" value={address} onFocus={event=>event.target.select()}/>}
    </dialog>
  </div>;
}
