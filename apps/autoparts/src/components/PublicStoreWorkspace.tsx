'use client';
import {SaveStoreButton} from './SavedStores';
import {purchaseCopy} from '@/lib/purchase-policy';
import PhotoGallery from './PhotoGallery';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Building2, Clock3, Copy, MapPin, Package, Phone, RefreshCw, Store } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import type { PublicStoreOffer, PublicStoreResponse } from '@/lib/public-store-types';
import { formatMoney, formatNumber } from '@/lib/format';
import { publicStoreCopy, publicCategoryName } from '@/lib/public-store-copy';
import { isMapPoint } from '@/lib/navigation-links';
import { api, ApiError } from './client-api';
import LocationMap from './LocationMap';
import NavigatorChooser from './NavigatorChooser';
import './PublicStoreWorkspace.css';

function PublicOffer({locale,offer,selected,onChoose}:{locale:Locale;offer:PublicStoreOffer;selected:boolean;onChoose?:(offer:PublicStoreOffer)=>void}) {
  const c=publicStoreCopy(locale),terms=offer.purchaseTerms;
  const condition=offer.itemCondition??offer.comparisonIdentity?.condition;
  const availability=Object.prototype.hasOwnProperty.call(c,offer.stockStatus)?c[offer.stockStatus as 'in_stock'|'out_of_stock'|'preorder'|'unknown']:c.unknown;
  return <article className={`public-store-offer${selected?' selected':''}`} aria-label={selected?c.selectedOffer:undefined}>
    <PhotoGallery photos={offer.photos} title={offer.name[locale]||offer.name.en} locale={locale}/><p>{offer.description?.[locale]}</p>{selected&&<p className="public-store-selected"><Package size={15}/>{c.selectedOffer}</p>}
    <div className="public-store-offer-heading"><div><span className="public-store-brand" dir="auto">{offer.brand}</span><h3 dir="auto">{offer.name[locale]||offer.name.en}</h3><p>{c.partNumber}: <bdi>{offer.partNumber}</bdi></p></div><div className="public-store-price"><small>{c.price}</small><strong>{terms.totalPrice===null?c.onRequest:<><bdi>{formatMoney(terms.totalPrice,locale)}</bdi> <span>{c.currency}</span></>}</strong><small>{offer.vatIncluded?c.vat:c.vatUnknown}</small></div></div>
    <div className="public-store-tags"><span>{c[offer.partKind]}</span><span>{condition?c[condition]:c.unknownCondition}</span><span className={`public-stock-${offer.stockStatus}`}>{availability}</span></div>
    <details><summary>{c.details}</summary><dl className="public-store-pack"><div><dt>{c.pack}</dt><dd><bdi>{formatNumber(terms.packQuantity,locale)}</bdi></dd></div><div><dt>{c.minimum}</dt><dd><bdi>{formatNumber(terms.minimumSalePacks,locale)}</bdi></dd></div><div><dt>{c.packs}</dt><dd><bdi>{formatNumber(terms.salePacks,locale)}</bdi></dd></div><div><dt>{c.purchase}</dt><dd><bdi>{formatNumber(terms.purchaseQuantity,locale)}</bdi></dd></div></dl>
    <p className="public-store-small">{offer.quantity===null?c.quantityUnknown:<>{c.quantity}: <bdi>{formatNumber(offer.quantity,locale)}</bdi></>}</p><p className="public-store-small">{c.delivery}</p></details>
    {onChoose&&<button className="primary-button" onClick={()=>onChoose(offer)}>{purchaseCopy(locale).choose}</button>}
  </article>;
}

export default function PublicStoreWorkspace({locale,branchId,offerId,requestedQuantity=1,onBranch,onBack,onChoose,canSave=false}:{locale:Locale;branchId:string;offerId:string|null;requestedQuantity?:number;onBranch:(id:string)=>void;onBack:()=>void;canSave?:boolean;onChoose?:(offer:PublicStoreOffer)=>void}) {
  const c=publicStoreCopy(locale),Back=locale==='ar'?ArrowRight:ArrowLeft;
  const [data,setData]=useState<PublicStoreResponse|null>(null),[error,setError]=useState<string|null>(null),[loading,setLoading]=useState(true),[retry,setRetry]=useState(0);
  const [copyState,setCopyState]=useState<{status:'copied'|'failed';text:string}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError(null);setData(null);setCopyState(null);
    const query=`?${new URLSearchParams({quantity:String(requestedQuantity),...(offerId?{offerId}:{})}).toString()}`;
    void api<PublicStoreResponse>(`public/branches/${encodeURIComponent(branchId)}${query}`,'GET',undefined,{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted)setData(result);})
      .catch(caught=>{if(!controller.signal.aborted)setError(caught instanceof ApiError?caught.code:'connectionError');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return()=>controller.abort();
  },[branchId,offerId,requestedQuantity,retry]);
  async function copy(text:string){try{await navigator.clipboard.writeText(text);setCopyState({status:'copied',text});}catch{setCopyState({status:'failed',text});}}
  const current=data?.branch.id===branchId&&data.offerId===offerId&&data.requestedQuantity===requestedQuantity?data:null;
  const point=current?.branch.locationAvailable&&current.branch.latitude!==null&&current.branch.longitude!==null?{latitude:current.branch.latitude,longitude:current.branch.longitude}:null;
  const hasLocation=!!current?.branch.locationAvailable&&isMapPoint(point);
  const copiedText=(text:string)=>copyState?.text===text?<div className="public-store-copy" role="status"><p>{copyState.status==='copied'?c.copied:c.copyFailed}</p>{copyState.status==='failed'&&<textarea aria-label={c.copyFailed} readOnly dir="auto" value={copyState.text} onFocus={event=>event.target.select()}/>}</div>:null;

  return <section className="content-width public-store-page" dir={locale==='ar'?'rtl':'ltr'} aria-label={c.title} aria-busy={loading}>
    <button type="button" className="text-button public-store-back" onClick={onBack}><Back size={18}/>{offerId?c.backOffer:c.back}</button>
    {loading&&<div className="public-store-state" role="status"><span className="spinner"/><p>{c.loading}</p></div>}
    {error&&<div className="public-store-state" role="alert"><Building2 size={30}/><p>{error==='OFFER_BRANCH_MISMATCH'?c.mismatch:error==='BRANCH_UNAVAILABLE'?c.unavailable:c.connection}</p><button type="button" className="secondary-button" onClick={()=>setRetry(value=>value+1)}><RefreshCw size={17}/>{c.retry}</button></div>}
    {current&&!loading&&!error&&<>
      <header className="public-store-heading"><div className="public-store-logo"><Store size={32}/></div><div><span>{c.title}</span><h1 dir="auto">{current.store.name[locale]||current.store.name.en}</h1><p dir="auto">{current.branch.name} · {current.branch.city}</p></div>{canSave&&<SaveStoreButton key={branchId} locale={locale} branchId={branchId}/>}</header>
      {offerId&&current.offers.some(offer=>offer.id===offerId)&&<section className="public-selected-offer">{current.offers.filter(offer=>offer.id===offerId).map(offer=><PublicOffer key={offer.id} locale={locale} offer={offer} onChoose={onChoose} selected/>)}</section>}
      <div className="public-store-layout"><div className="public-store-main">
        <section className="public-store-card"><PhotoGallery photos={current.store.photos} title={current.store.name[locale]||current.store.name.en} locale={locale}/><h2>{c.about}</h2><p className="public-store-description" dir="auto">{current.store.description||c.noDescription}</p>{(current.store.specialization.brands.length>0||current.store.specialization.categories.length>0)&&<><h3>{c.specialization}</h3><div className="public-store-tags">{current.store.specialization.brands.map(brand=><span key={`b-${brand}`} dir="auto">{brand}</span>)}{current.store.specialization.categories.map(category=><span key={`c-${category}`}>{publicCategoryName(category,locale)}</span>)}</div><p className="public-store-small">{c.specializationHint}</p></>}</section>
        <section className="public-store-card public-store-location"><div className="public-store-section-heading"><h2><MapPin size={20}/>{c.branch}</h2>{current.branches.length>1&&<select aria-label={c.branch} value={branchId} onChange={event=>{if(event.target.value!==branchId)onBranch(event.target.value);}}>{current.branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name} · {branch.city}</option>)}</select>}</div><p className="public-store-small">{c.branchHint}</p>
          {hasLocation?<><div className="public-store-address"><strong>{c.address}</strong><p dir="auto">{[current.branch.city,current.branch.district,current.branch.address].filter(Boolean).join(' · ')}</p><button type="button" className="text-button" onClick={()=>void copy(current.branch.address!)}><Copy size={16}/>{c.copyAddress}</button>{copiedText(current.branch.address!)}</div><LocationMap locale={locale} point={point}/>{current.branch.entranceNote&&<p className="public-store-entrance"><strong>{c.entrance}: </strong><span dir="auto">{current.branch.entranceNote}</span></p>}</>:<p className="public-store-location-pending" role="status">{current.branch.locationStatus==='no_pickup'?c.noPickup:c.unconfirmed}</p>}
        </section>
      </div><aside className="public-store-card public-store-contact"><h2>{c.contacts}</h2><h3 dir="auto">{current.branch.name}</h3><p dir="auto"><MapPin size={16}/>{current.branch.city}</p>
        {<>{hasLocation&&<p className="public-store-pickup">{c.pickup}</p>}<div className="public-store-contact-section"><h3><Clock3 size={17}/>{c.hours}</h3><p dir="auto">{current.branch.hours||c.hoursUnknown}</p></div><div className="public-store-contact-section"><h3><Phone size={17}/>{c.phone}</h3>{current.branch.workPhone?<><a className="public-store-phone" href={`tel:${current.branch.workPhone}`} aria-label={`${c.call}: ${current.branch.workPhone}`}><bdi>{current.branch.workPhone}</bdi></a><div className="public-store-contact-actions"><a className="secondary-button" href={`tel:${current.branch.workPhone}`}><Phone size={16}/>{c.call}</a><button type="button" className="text-button" onClick={()=>void copy(current.branch.workPhone)}><Copy size={16}/>{c.copyPhone}</button></div>{copiedText(current.branch.workPhone)}</>:<p>{c.phoneUnknown}</p>}</div><NavigatorChooser locale={locale} point={point} address={current.branch.address??''} pickupAvailable={current.branch.pickupAvailable} locationConfirmed={current.branch.locationConfirmed}/></>}
        {!hasLocation&&<p className="public-store-small">{current.branch.locationStatus==='no_pickup'?c.noPickup:c.unconfirmed}</p>}

      </aside></div>
      <section className="public-store-offers"><div className="public-store-section-heading"><h2><Package size={21}/>{c.offers}</h2><span dir="auto">{current.branch.name}</span></div><p className="public-store-small">{c.fitment}</p>{current.offers.length?<div className="public-store-offer-list">{current.offers.filter(offer=>offer.id!==offerId).map(offer=><PublicOffer key={offer.id} locale={locale} offer={offer} onChoose={onChoose} selected={offer.id===offerId}/>)}</div>:<p>{c.noOffers}</p>}</section>
    </>}
  </section>;
}
