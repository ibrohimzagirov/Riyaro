'use client';

import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import type { Locale } from '@/lib/i18n';
import { isMapPoint, navigationLinks, type MapPoint } from '@/lib/navigation-links';
import { locationCopy } from '@/lib/location-copy';
import 'leaflet/dist/leaflet.css';
import './Location.css';

export default function LocationMap({locale,point,editable=false,disabled=false,onChange}:{
  locale:Locale;point:MapPoint|null;editable?:boolean;disabled?:boolean;onChange?:(point:MapPoint)=>void;
}) {
  const c=locationCopy(locale), container=useRef<HTMLDivElement>(null), map=useRef<LeafletMap|null>(null), marker=useRef<Marker|null>(null);
  const latest=useRef({point,onChange,disabled});
  const [failed,setFailed]=useState(false),[loaded,setLoaded]=useState(false),[ready,setReady]=useState(false),[expanded,setExpanded]=useState(false);
  useEffect(()=>{latest.current={point,onChange,disabled};},[point,onChange,disabled]);
  useEffect(()=>{
    let disposed=false; let hasLoaded=false; let observer:ResizeObserver|undefined; let timer:ReturnType<typeof setTimeout>|undefined;
    void import('leaflet').then(L=>{
      if(disposed||!container.current)return;
      const initial=latest.current.point;
      const instance=L.map(container.current,{scrollWheelZoom:false,zoomControl:true,attributionControl:false});
      map.current=instance;setReady(true);
      // The overview is only a camera position: it is never a saved branch marker.
      instance.setView(isMapPoint(initial)?[initial.latitude,initial.longitude]:[24,45],isMapPoint(initial)?16:5);
      const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        minZoom:3,maxZoom:19,keepBuffer:0,updateWhenIdle:true,referrerPolicy:'strict-origin-when-cross-origin',
      }).addTo(instance);
      tiles.on('tileload',()=>{if(!disposed){hasLoaded=true;setLoaded(true);setFailed(false);}});
      tiles.on('tileerror',()=>{if(!disposed)setFailed(true);});
      timer=setTimeout(()=>{if(!disposed&&!hasLoaded)setFailed(true);},12000);
      const sync=()=>{
        const current=latest.current.point;
        if(!isMapPoint(current)){marker.current?.remove();marker.current=null;return;}
        if(!marker.current){
          marker.current=L.marker([current.latitude,current.longitude],{
            draggable:editable&&!latest.current.disabled,keyboard:true,title:c.mapLabel,
            icon:L.divIcon({className:'location-pin',html:'<span aria-hidden="true"></span>',iconSize:[30,38],iconAnchor:[15,38]}),
          }).addTo(instance);
          marker.current.on('dragend',()=>{const selected=marker.current?.getLatLng().wrap();if(selected&&!latest.current.disabled)latest.current.onChange?.({latitude:selected.lat,longitude:selected.lng});});
        }else marker.current.setLatLng([current.latitude,current.longitude]);
        if(editable&&!latest.current.disabled)marker.current.dragging?.enable();else marker.current.dragging?.disable();
      };
      instance.on('click',event=>{if(editable&&!latest.current.disabled)latest.current.onChange?.({latitude:event.latlng.lat,longitude:event.latlng.wrap().lng});});
      instance.on('location:sync',sync);sync();
      observer=new ResizeObserver(()=>instance.invalidateSize());observer.observe(container.current);
    }).catch(()=>{if(!disposed)setFailed(true);});
    return()=>{disposed=true;if(timer)clearTimeout(timer);observer?.disconnect();map.current?.remove();map.current=null;marker.current=null;};
  },[locale,editable,c.mapLabel]);
  useEffect(()=>{
    const instance=map.current;if(!instance)return;
    instance.fire('location:sync');
    if(isMapPoint(point)){const current=instance.getCenter();if(current.lat!==point.latitude||current.lng!==point.longitude)instance.setView([point.latitude,point.longitude],Math.max(instance.getZoom(),16));}
  },[point?.latitude,point?.longitude,disabled]);
  const external=isMapPoint(point)?navigationLinks(point).browser:null;
  return <div className={`location-map-shell${expanded?' expanded':''}`}>
    <div className="location-map" ref={container} role="region" aria-label={c.mapLabel} dir="ltr"/>
    {!loaded&&!failed&&<p className="location-map-status" role="status">{c.loadingMap}</p>}
    {failed&&<p className="location-map-warning" role="status">{c.mapFailed}</p>}
    <div className="location-map-tools"><button type="button" className="text-button" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?c.collapse:c.expand}</button>{editable&&<button type="button" className="text-button" disabled={disabled||!ready} onClick={()=>{const center=map.current?.getCenter().wrap();if(center)onChange?.({latitude:center.lat,longitude:center.lng});}}>{c.useCenter}</button>}{external&&<a href={external} target="_blank" rel="noopener noreferrer">{c.external}</a>}</div>
    <small className="location-attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></small>
  </div>;
}
