'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { isMapPoint, parseMapPoint, type MapPoint } from '@/lib/navigation-links';
import { locationCopy } from '@/lib/location-copy';
import { api } from './client-api';
import LocationMap from './LocationMap';
import './Location.css';

import { locationWithPoint, type LocationDraft } from '@/lib/location-draft';
export { emptyLocationDraft, type LocationDraft } from '@/lib/location-draft';
type SearchResult=MapPoint&{id:string;label:string};
export default function LocationEditor({locale,value,city,disabled=false,invalid=false,onChange}:{
  locale:Locale;value:LocationDraft;city:string;disabled?:boolean;invalid?:boolean;onChange:(value:LocationDraft)=>void;
}) {
  const c=locationCopy(locale),id=useId(),address=value.address??'';
  const [query,setQuery]=useState(''),[results,setResults]=useState<SearchResult[]>([]),[searchState,setSearchState]=useState<'busy'|'empty'|'failed'|'too_long'|null>(null);
  const [geoState,setGeoState]=useState<'busy'|'failed'|'selected'|null>(null);
  const alive=useRef(true),controller=useRef<AbortController|null>(null),latest=useRef({value,onChange,disabled});
  useEffect(()=>{latest.current={value,onChange,disabled};},[value,onChange,disabled]);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;controller.current?.abort();};},[]);
  const point=parseMapPoint(value.latitude,value.longitude);
  const hasCoordinates=!!value.latitude.trim()||!!value.longitude.trim();
  const badCoordinates=(invalid||hasCoordinates)&&!point;
  function setPoint(next:MapPoint,address?:string){if(!isMapPoint(next)||latest.current.disabled)return;latest.current.onChange(locationWithPoint(latest.current.value,next,address));}
  function set(field:keyof LocationDraft,next:string|boolean){onChange({...value,[field]:next,...(field==='locationConfirmed'?{}:{locationConfirmed:false})});}
  async function search(){
    const text=(query.trim()||[address,city].filter(Boolean).join(', ')).trim();
    if(disabled||!text||searchState==='busy')return;
    if(text.length>200){setSearchState('too_long');setResults([]);return;}
    controller.current?.abort();const request=new AbortController();controller.current=request;setSearchState('busy');setResults([]);
    try{const response=await api<{results:SearchResult[]}>('maps/search','POST',{query:text},{signal:request.signal});if(!request.signal.aborted){const matches=response.results.filter(isMapPoint);setResults(matches);setSearchState(matches.length?null:'empty');}}
    catch{if(!request.signal.aborted)setSearchState('failed');}
  }
  function locate(){
    if(disabled||geoState==='busy')return;
    if(!navigator.geolocation){setGeoState('failed');return;}
    setGeoState('busy');
    navigator.geolocation.getCurrentPosition(position=>{if(!alive.current||latest.current.disabled)return;setPoint({latitude:position.coords.latitude,longitude:position.coords.longitude});setGeoState('selected');},()=>{if(alive.current)setGeoState('failed');},{enableHighAccuracy:true,timeout:12000,maximumAge:0});
  }
  return <fieldset className="location-editor" disabled={disabled}><legend>{c.title}</legend>
    <div className="location-fields"><label htmlFor={`${id}-district`}>{c.district}<input id={`${id}-district`} dir="auto" value={value.district} maxLength={120} onChange={event=>set('district',event.target.value)}/></label><label htmlFor={`${id}-entrance`}>{c.entrance}<input id={`${id}-entrance`} dir="auto" value={value.entranceNote} maxLength={400} onChange={event=>set('entranceNote',event.target.value)}/></label></div>
    <label className="location-search-label" htmlFor={`${id}-search`}>{c.search}</label><div className="location-search"><input id={`${id}-search`} aria-label={c.searchLabel} aria-describedby={`${id}-search-hint`} dir="auto" maxLength={200} value={query} placeholder={[address,city].filter(Boolean).join(', ')} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();void search();}}}/><button className="secondary-button" type="button" disabled={disabled||searchState==='busy'||!(query.trim()||address.trim()||city.trim())} onClick={()=>void search()}><Search size={17}/>{searchState==='busy'?c.searching:c.find}</button></div><small id={`${id}-search-hint`}>{c.searchHint}</small>
    {searchState==='too_long'&&<p role="alert" className="location-warning">{c.searchTooLong}</p>}{searchState==='empty'&&<p role="status">{c.noResults}</p>}{searchState==='failed'&&<p role="status" className="location-warning">{c.searchFailed}</p>}
    {results.length>0&&<ul className="location-results">{results.map(result=><li key={result.id}><button type="button" dir="auto" onClick={()=>{setPoint(result,result.label);setResults([]);setGeoState(null);}}>{result.label}</button></li>)}</ul>}
    <button type="button" className="secondary-button location-geolocation" disabled={disabled||geoState==='busy'} onClick={locate}><LocateFixed size={18}/>{geoState==='busy'?c.locating:c.myLocation}</button>
    {(geoState==='failed'||geoState==='selected')&&<p role="status" className="location-warning">{geoState==='failed'?c.geoFailed:c.geoHint}</p>}
    <p>{point?c.mapHint:c.emptyMap}</p><LocationMap locale={locale} point={point} editable disabled={disabled} onChange={next=>{setPoint(next);setGeoState(null);}}/>
    <div className="location-fields location-coordinates">{(['latitude','longitude'] as const).map(field=><label key={field} htmlFor={`${id}-${field}`}>{c[field]}<input id={`${id}-${field}`} dir="ltr" inputMode="decimal" maxLength={40} value={value[field]} aria-invalid={badCoordinates} aria-describedby={badCoordinates?`${id}-coordinates-error`:undefined} onChange={event=>set(field,event.target.value)}/></label>)}</div>
    {badCoordinates&&<p id={`${id}-coordinates-error`} role="alert" className="location-warning">{c.invalidCoordinates}</p>}
    <label className="location-confirm"><input type="checkbox" checked={value.locationConfirmed} disabled={disabled||!point||!address.trim()} onChange={event=>set('locationConfirmed',event.target.checked)}/><span>{c.confirm}</span></label>
    <p className={value.locationConfirmed?'location-confirmed':'location-note'} role="status">{value.locationConfirmed?c.confirmed:!point||!address.trim()?c.needsAddress:c.draft}</p><small>{c.draft}</small>
  </fieldset>;
}
