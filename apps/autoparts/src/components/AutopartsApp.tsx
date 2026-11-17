'use client';
import AppNavigation from './AppNavigation';
import StoreSectionNavigation from './StoreSectionNavigation';
import {storeSection,storeDeskCopy} from '@/lib/store-desk';
import InstallApp from './InstallApp';
import UnifiedMessages from './UnifiedMessages';
import {ProductContact, type ProductContactTarget, type ProductDrafts} from './ProductMessages';
import {productMessageCopy} from '@/lib/product-message-copy';
import PhotoGallery from './PhotoGallery';
import AppearanceControl from './AppearanceControl';
import {navigationLinks,isMapPoint} from '@/lib/navigation-links';

import {isDemoVinSearch,demoVinSearchNotice} from '@/lib/demo-vin-fixtures';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight, Bookmark, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, Disc3, Filter, Globe2, Layers3, LogOut, MapPin, Package, Search, Settings2, ShieldCheck, ShoppingBag, FileText, MessageSquare, Sparkles, Store, UserRound, UsersRound, Wrench, X, Zap, CarFront, ClipboardCheck, Plus } from 'lucide-react';
import {matchesPartSearch} from '@/lib/search';
import { normalizeSearch, translate, type Locale } from '@/lib/i18n';
import { api, ApiError, readLocal, writeLocal, setApiWorkspace } from './client-api';
import WorkshopCabinet from './WorkshopCabinet';
import WorkshopStoreExtension from './WorkshopStoreExtension';
import SellerWorkspace,{type SellerTab} from './SellerWorkspace';
import {useNavigationHistory} from './useNavigationHistory';
import GuestCartContinuation,{type GuestIntent} from './GuestCartContinuation';
import {hasOrderVin} from '@/lib/purchase-policy';
import {SavedStores,SaveStoreButton} from './SavedStores';
import PublicStoreWorkspace from './PublicStoreWorkspace';
import {purchaseCopy} from '@/lib/purchase-copy';
import type {PurchaseTerms} from '@/lib/price-order';
import type {OfferPurchaseMetadata} from '@/lib/offer-purchase';
import './Purchase.css';
import './StoreCatalog.css';
import type {NavigationState,AppView} from '@/lib/navigation-state';
import BranchWorkspace,{BranchSelector,InvitationInbox} from './BranchWorkspace';
import LoginWorkspace from './LoginWorkspace';
import {loginCopy} from '@/lib/login-copy';
import BranchLabel from './BranchLabel';
import type {PublicBranch} from '@/lib/public-branch';
import RegistrationWorkspace, {WorkspaceSelector} from './RegistrationWorkspace';
import OrganizationWorkspace, {OperatorReviewWorkspace} from './OrganizationWorkspace';
import type {Workspace, WorkspaceState, Participant} from '@/lib/workspace-types';
import {workspaceNavigationCopy} from '@/lib/workspace-navigation-copy';
import { buyerCopy, type BuyerCopyKey } from '@/lib/buyer-copy';
import {groupOffers, type ComparisonIdentity } from '@/lib/catalog-comparison';
import { formatMoney, formatDate, formatNumber, formatOfferCount, formatRelativeDate } from '@/lib/format';
import { designCopy } from '@/lib/design-copy';
import TradingWorkspace, { type Cart } from './TradingWorkspace';
import { type MessageDraftStore, type MessageTarget } from './MessagesWorkspace';
import VehicleWorkspace, { useVehicleGarage } from './VehicleWorkspace';
import FitmentWorkspace, { FitmentRequestModal, type CheckStore } from './FitmentWorkspace';
import { vehicleCopy, vehicleError, type VehicleCopyKey } from '@/lib/vehicle-copy';
import { type FitmentResult, type VehicleResolution } from '@/lib/vehicle-types';

type Localized = { ar: string; en: string; ru: string };
type Offer = Partial<OfferPurchaseMetadata> & {photos?:string[];description?:Localized;purchaseTerms?:PurchaseTerms; branchId?:string;branch?:PublicBranch|null;id: string; partNumber: string; brand: string; name: Localized; category: string; price: string|null; currency: 'SAR'; quantity: number | null; stockStatus: 'in_stock' | 'out_of_stock' | 'unknown' | 'preorder'; city: string; storeName: Localized; organizationId: string; checkedAt: string | null; vatIncluded: boolean; comparisonIdentity?: ComparisonIdentity | null; fitment?: FitmentResult };
type SearchResult = {nextCursor?:string|null;totalOffers?:number;minPrice?:string|null;taxUnspecifiedOffers?:Offer[]; vehicleId:string|null; vehicleVersion:number|null; city:string|null; status:'general'|'ready'|'ambiguous'|'unsupported'|'unavailable'; resolution:VehicleResolution|null; offers:Offer[]; unknownOffers?:Offer[]; storesForCheck:CheckStore[] };
type Persona = 'buyer' | 'owner' | 'staff' | 'operator' | 'workshop';
type User = { id: string; name: string; role: Exclude<Persona,'workshop'>; organizationId: string | null; workspace: Workspace };
type Bootstrap = { user: User | null; workspaceState:WorkspaceState|null; demo: boolean; offers: Offer[]; organizations: { id: string; name: Localized; city: string }[]; connector: unknown };
type View=AppView;
function workspaceHome(user:User|null):View {const w=user?.workspace;if(!w||w.kind==='personal')return 'catalog';if(w.kind==='operator')return 'reviews';if(w.kind==='workshop')return 'workshop';return w.kind==='store'&&w.status==='active'?'store':'organization';}
function partIdentity(offer: Offer): string { return JSON.stringify([normalizeSearch(offer.brand), normalizeSearch(offer.partNumber)]); }
function Mark({ small = false }: { small?: boolean }) { return <img className={`ghiyaro-mark ${small ? 'small' : ''}`} src="/brand/ghiyaro-outline.svg" width={44} height={44} alt="" aria-hidden="true"/>; }
function PartArt({ category, large = false }: { category: string; large?: boolean }) {
  if (category === 'brakes') return <svg className={large ? 'part-svg large' : 'part-svg'} viewBox="0 0 160 140" aria-hidden="true"><defs><linearGradient id={large ? 'disc-lg' : 'disc'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e4e8e6" /><stop offset="1" stopColor="#7d9189" /></linearGradient></defs><ellipse cx="80" cy="112" rx="53" ry="10" fill="#173b2d" opacity=".08"/><g transform="translate(80 66) rotate(-22)"><ellipse rx="53" ry="49" fill="#637b70"/><ellipse cy="-5" rx="53" ry="49" fill={`url(#${large ? 'disc-lg' : 'disc'})`} stroke="#779084" strokeWidth="2"/><ellipse cy="-5" rx="35" ry="32" fill="none" stroke="#bdc9c3" strokeWidth="1.5"/><ellipse cy="-5" rx="20" ry="18" fill="#90a79b" stroke="#718e7e" strokeWidth="2"/><ellipse cy="-5" rx="9" ry="8" fill="#254e3b"/>{[0,60,120,180,240,300].map(n=><circle key={n} cx={Math.cos(n*Math.PI/180)*42} cy={Math.sin(n*Math.PI/180)*38-5} r="2.5" fill="#718c7d"/>)}</g><path d="M115 39q26 18 10 53l-18-6q12-24-7-38z" fill="#c7da7a" stroke="#8fa74b" strokeWidth="2"/></svg>;
  if (category === 'electrical') return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><ellipse cx="80" cy="114" rx="45" ry="8" fill="#173b2d" opacity=".08"/><path d="M42 46l63-8 16 16v53l-63 10-16-15z" fill="#456b57"/><path d="M42 46l16 15 63-7-16-16z" fill="#8ca393"/><path d="M58 61v56l63-10V54z" fill="#294e3b"/><path d="M55 43v-9h14v8M92 38v-9h14v8" fill="#bed07b"/><path d="M85 70l-12 20h12l-4 15 20-25H89l8-13z" fill="#d9e894"/></svg>;
  if (category === 'suspension') return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><g transform="rotate(24 80 70)"><rect x="75" y="13" width="10" height="109" rx="5" fill="#94a69a"/><rect x="66" y="38" width="28" height="67" rx="7" fill="#456b57"/>{[36,48,60,72,84].map(y=><path key={y} d={`M57 ${y}q46-12 46 0t-46 12`} fill="none" stroke="#bed07b" strokeWidth="6"/>)}<circle cx="80" cy="16" r="8" fill="none" stroke="#456b57" strokeWidth="7"/><circle cx="80" cy="122" r="8" fill="none" stroke="#456b57" strokeWidth="7"/></g></svg>;
  return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><ellipse cx="80" cy="115" rx="37" ry="8" fill="#173b2d" opacity=".08"/><path d="M49 43v61q31 25 62 0V43z" fill="#a9bba9"/><path d="M54 43v61M63 45v65M72 46v66M81 47v65M90 45v66M99 43v64M107 43v61" stroke="#728d75" strokeWidth="3"/><ellipse cx="80" cy="43" rx="31" ry="15" fill="#d5dfb3" stroke="#8ea277" strokeWidth="3"/><ellipse cx="80" cy="43" rx="13" ry="6" fill="#45634d"/><path d="M49 100v7q31 24 62 0v-7q-31 22-62 0" fill="#355d43"/></svg>;
}
function Modal({ title, close, children, closeLabel, wide = false }: { title: string; close: () => void; children: ReactNode; closeLabel: string; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; const trigger = document.activeElement; d?.showModal(); return () => { d?.close(); if(trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true}); }; }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }} aria-label={title}><div className="modal-inner"><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label={closeLabel}><X size={21}/></button></div>{children}</div></dialog>;
}

function checkedEpoch(value:string|null,now:number){const time=value?Date.parse(value):NaN;return Number.isFinite(time)&&time<=now?time:0;}
function Freshness({value,locale,now}:{value:string|null;locale:Locale;now:number}) {
  const valid=Boolean(value&&Number.isFinite(Date.parse(value))&&Date.parse(value)<=now);
  return <div className={`freshness ${valid?'known':'unknown'}`}><span>{formatRelativeDate(value,locale,now)}</span>{valid&&<time dateTime={value!}>{formatDate(value!,locale)} · {designCopy(locale,'exactTime')}</time>}</div>;
}

export default function AutopartsApp() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [localeReady, setLocaleReady] = useState(false);
  const t = useCallback((key: string) => translate(locale, key), [locale]);
  const d=(key:Parameters<typeof designCopy>[1])=>designCopy(locale,key);
  const v=(key:VehicleCopyKey)=>vehicleCopy(locale,key);
  const b=(key:BuyerCopyKey)=>buyerCopy(locale,key);
  const wn=workspaceNavigationCopy(locale);
  const pc=purchaseCopy(locale);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer);},[]);
  const searchInputRef=useRef<HTMLInputElement>(null);
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('catalog');
  const [workspaceState,setWorkspaceState]=useState<WorkspaceState|null>(null);
  const [registrationKind,setRegistrationKind]=useState<Participant|undefined>(undefined);
  const [scopeError,setScopeError]=useState('');
  const [sellerTab,setSellerTab]=useState<SellerTab>('inventory');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [stockOnly, setStockOnly] = useState(false);
  const [sort, setSort] = useState('priceLow');
  const [requestedQuantity,setRequestedQuantity]=useState(1);
  const [quantityInput,setQuantityInput]=useState('1');
  const [condition,setCondition]=useState('');const [partKind,setPartKind]=useState('');
  const [publicBranchId,setPublicBranchId]=useState<string|null>(null);const [publicOfferId,setPublicOfferId]=useState<string|null>(null);
  const [returnView,setReturnView]=useState<'catalog'|'saved'>('catalog');const validDetail=useRef<{key:string;id:string}|null>(null);
  const [detailOfferId,setDetailOfferId]=useState<string|null>(null);const [paging,setPaging]=useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesReady, setFavoritesReady] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [groupLimits,setGroupLimits]=useState<Record<string,number>>({});
  const [storePreviewLimit,setStorePreviewLimit]=useState(6);
  const [installRequest,setInstallRequest]=useState(0);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cart, setCart] = useState<Cart|null>(null);
  const [productContact,setProductContact]=useState<ProductContactTarget|null>(null);
  const [productTarget,setProductTarget]=useState<string|null>(null);
  const [messageMode,setMessageMode]=useState<'products'|'orders'>('products');
  const productDrafts:ProductDrafts=useRef({});
  const selectionDraftAccount=useRef('');
  const selectionDrafts=useRef<Record<string,{text:string;key?:string;attempt?:string}>>({});
  const [messageTarget, setMessageTarget] = useState<MessageTarget|null>(null);
  const [selectedOrderId,setSelectedOrderId]=useState<string|null>(null);
  const [selectedRequestId,setSelectedRequestId]=useState<string|null>(null);
  const [workContext,setWorkContext]=useState(false);
  const [fitmentContext,setFitmentContext]=useState<'buyer'|'seller'>('buyer');
  const [messagingBusy, setMessagingBusy] = useState(false);
  const messageDrafts = useRef<MessageDraftStore>({accountId:'guest',entries:{}});
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState('');
  const [cartToast, setCartToast] = useState(false);
  const [guestIntent,setGuestIntent]=useState<GuestIntent|null>(null);
  const saveGuestIntent=(next:GuestIntent|null)=>{setGuestIntent(next);try{if(next)sessionStorage.setItem('nurtech.guestIntent',JSON.stringify(next));else sessionStorage.removeItem('nurtech.guestIntent');}catch{}};
  useEffect(()=>{try{const raw=JSON.parse(sessionStorage.getItem('nurtech.guestIntent')??'null');if(raw&&typeof raw.id==='string'&&typeof raw.offer?.id==='string'&&typeof raw.offer.partNumber==='string'&&typeof raw.offer.price==='string'&&raw.offer.name&&raw.offer.storeName&&Date.now()-raw.createdAt<3600000)setGuestIntent(raw);}catch{}},[]);
  const [ackOffer, setAckOffer] = useState<Offer|null>(null);
  const [stockAcknowledged, setStockAcknowledged] = useState(false);
  const updateCart = useCallback((next:Cart)=>setCart(next),[]);
  const resultRef = useRef<HTMLElement>(null);
  const loadGeneration=useRef(0);
  const load = useCallback(async (destination?:View|'home') => {
    const generation=++loadGeneration.current;
    setError(''); setLoading(true);
    try {const next=await api<Bootstrap>('bootstrap');if(generation!==loadGeneration.current)return;setApiWorkspace(next.user?.workspace.key??null,next.user?.id??null,next.user?.workspace.selectedBranchId??null);setData(next);setWorkspaceState(next.workspaceState);if(destination){setView(destination==='home'?workspaceHome(next.user):destination);if(destination==='home')setSellerTab('inventory');}}
    catch (e) {if(generation!==loadGeneration.current)return;setData(null);setWorkspaceState(null);setApiWorkspace(null);setError(e instanceof ApiError ? e.code : 'loadError');}
    finally { if(generation===loadGeneration.current)setLoading(false); }
  }, []);
  useEffect(() => { void load('home'); const stored = readLocal('nurtech.locale'); if (stored === 'ar' || stored === 'en' || stored === 'ru') setLocale(stored); setLocaleReady(true); }, [load]);
  useEffect(() => { if (!localeReady) return; document.documentElement.lang = locale; document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'; writeLocal('nurtech.locale', locale); }, [locale, localeReady]);
  const activeWorkspace=data?.user?.workspace;
  const personalMode=!activeWorkspace||activeWorkspace.kind==='personal';
  const accountId=data?.user?.id??'guest';
  const accountKey=accountId+'.'+(activeWorkspace?.key??'personal')+'.'+(activeWorkspace?.selectedBranchId??'network');
  useEffect(()=>{if(!data?.user||!guestIntent)return;if(guestIntent.accountId&&guestIntent.accountId!==data.user.id)saveGuestIntent(null);else if(!guestIntent.accountId)saveGuestIntent({...guestIntent,accountId:data.user.id});},[data?.user?.id,guestIntent?.id]);
  const eligibleVehicleOwner=Boolean(data?.user&&personalMode&&!activeWorkspace?.accessLost&&data.user.role!=='operator');
  const vehicleGarage=useVehicleGarage(accountKey,eligibleVehicleOwner);
  const {garage,activeVehicle}=vehicleGarage;
  const pm=productMessageCopy(locale);
  const productAccount=useRef(accountId);
  useEffect(()=>{if(productAccount.current!==accountId){productDrafts.current={};setProductTarget(null);setProductContact(old=>old?.accountId==='guest'&&accountId!=='guest'?{...old,accountId}:null);productAccount.current=accountId;}},[accountId]);
  const [guestCity,setGuestCity]=useState('');
  useEffect(()=>{const value=readLocal('nurtech.searchCity');if(value&&['Riyadh','Jeddah','Dammam'].includes(value))setGuestCity(value);},[]);
  const city=eligibleVehicleOwner?(garage?.city??''):guestCity;
  const [garageOpen,setGarageOpen]=useState(false);
  const [garageAdd,setGarageAdd]=useState(false);
  const [pendingGarage,setPendingGarage]=useState(false);
  const [contextNotice,setContextNotice]=useState<'vehicle'|'city'|null>(null);
  const [checkStore,setCheckStore]=useState<CheckStore|null>(null);
  const [checkSent,setCheckSent]=useState(false);
  const [checkQuery,setCheckQuery]=useState('');
  const [hasUnread,setHasUnread]=useState(false);
  const [storeProductUnread,setStoreProductUnread]=useState(false);
  useEffect(()=>{
    setStoreProductUnread(false);if(activeWorkspace?.kind!=='store'||!activeWorkspace.permissions.includes('seller.messages'))return;
    const controller=new AbortController();let pending=false;
    const poll=async()=>{if(pending||document.visibilityState==='hidden')return;pending=true;try{let before:string|null=null,unread=false;do{const page:{threads:{unreadCount:number}[];nextBefore:string|null}=await api('product-conversations'+(before?'?before='+before:''),'GET',undefined,{signal:controller.signal});unread=page.threads.some(t=>t.unreadCount>0);before=page.nextBefore;}while(before&&!unread);if(!controller.signal.aborted)setStoreProductUnread(unread);}catch{}finally{pending=false;}};
    void poll();const timer=setInterval(()=>void poll(),15000);return()=>{controller.abort();clearInterval(timer);};
  },[accountKey,view,activeWorkspace?.kind]);
  useEffect(()=>{
    setHasUnread(false);if(!eligibleVehicleOwner)return;let live=true;let polling=false;const controller=new AbortController();
    const poll=async()=>{if(polling||document.visibilityState==='hidden')return;polling=true;try{let cursor:string|null=null;let unread=false;do{const page:{threads:{unreadCount:number}[];nextCursor:string|null}=await api<{threads:{unreadCount:number}[];nextCursor:string|null}>(`inbox?context=buyer&limit=100${cursor?`&cursor=${encodeURIComponent(cursor)}`:''}`,'GET',undefined,{signal:controller.signal});unread=page.threads.some(row=>row.unreadCount>0);cursor=page.nextCursor;}while(cursor&&!unread);if(!unread){let before:string|null=null;do{const products:{threads:{unreadCount:number}[];nextBefore:string|null}=await api('product-conversations'+(before?'?before='+before:''),'GET',undefined,{signal:controller.signal});unread=products.threads.some(row=>row.unreadCount>0);before=products.nextBefore;}while(before&&!unread);}if(live)setHasUnread(unread);}catch{}finally{polling=false;}};
    void poll();const timer=setInterval(()=>void poll(),20000);return()=>{live=false;controller.abort();clearInterval(timer);};
  },[accountKey,eligibleVehicleOwner,view]);
  const [fitmentSearch,setFitmentSearch]=useState<{key:string;result:SearchResult}|null>(null);
  const [fitmentError,setFitmentError]=useState('');
  const [searchRevision,setSearchRevision]=useState(0);
  const [searching,setSearching]=useState(false);
  const contextReady=!loading&&!profileBusy&&(!eligibleVehicleOwner||(!vehicleGarage.busy&&garage!==null));
  const searchKey=JSON.stringify([accountKey,activeVehicle?.id,activeVehicle?.version,city,query,category,brand,stockOnly,requestedQuantity,condition,partKind,view==='saved'?favorites:null,view==='saved'&&favoritesReady,searchRevision,contextReady]);
  const savedParts=view==='saved'?favorites.flatMap(value=>{try{const pair=JSON.parse(value);return Array.isArray(pair)&&pair.length===2&&pair.every(item=>typeof item==='string')?[{brand:pair[0],partNumber:pair[1]}]:[];}catch{return [];}}):undefined;
  const currentSearch=useRef(searchKey);currentSearch.current=searchKey;
  const searchResult=fitmentSearch?.key===searchKey?fitmentSearch.result:null;
  useEffect(()=>{
    const controller=new AbortController();setFitmentError('');setSelected(null);setAckOffer(null);setCheckStore(null);
    if(!contextReady){setSearching(false);setFitmentSearch(null);return()=>controller.abort();}
    setSearching(true);
    const key=searchKey;
    void api<SearchResult>('fitment/search','POST',{vehicleId:activeVehicle?.id??null,vehicleVersion:activeVehicle?.version??null,city:city||null,query,category,brand,stockOnly,requestedQuantity,condition,partKind,savedParts,limit:30},{signal:controller.signal}).then(result=>{
      if(!controller.signal.aborted&&currentSearch.current===key&&result.vehicleId===(activeVehicle?.id??null)&&result.vehicleVersion===(activeVehicle?.version??null)&&(result.city??'')===city)setFitmentSearch({key,result});
    }).catch(e=>{if(!controller.signal.aborted&&currentSearch.current===key)setFitmentError(e instanceof ApiError?e.code:'connectionError');}).finally(()=>{if(!controller.signal.aborted&&currentSearch.current===key)setSearching(false);});
    return()=>controller.abort();
  },[searchKey]);
  const loadMore=async()=>{if(paging||!searchResult?.nextCursor)return;const key=searchKey;setPaging(true);try{const result=await api<SearchResult>('fitment/search','POST',{vehicleId:activeVehicle?.id??null,vehicleVersion:activeVehicle?.version??null,city:city||null,query,category,brand,stockOnly,requestedQuantity,condition,partKind,savedParts,limit:30,cursor:searchResult.nextCursor});if(currentSearch.current===key)setFitmentSearch(previous=>previous?.key===key?{key,result:{...result,offers:[...previous.result.offers,...result.offers]}}:previous);}catch(e){if(currentSearch.current===key){setFitmentError(e instanceof ApiError?e.code:'connectionError');setSearchRevision(n=>n+1);}}finally{setPaging(false);}};
  const openDetail=(offer:Offer)=>{validDetail.current={key:searchKey,id:offer.id};setDetailOfferId(offer.id);setSelected(offer);};
  const closeDetail=()=>{validDetail.current=null;setDetailOfferId(null);setSelected(null);};
  const chooseStoreOffer=(offer:{id:string;partNumber:string})=>{setQuery(offer.partNumber);setQueryInput(offer.partNumber);setBrand('');setCategory('');setStockOnly(false);setCondition('');setPartKind('');changeCity('');setDetailOfferId(offer.id);setView('catalog');setSearchRevision(n=>n+1);};
  const openPublicBranch=(branchId:string,offerId:string|null=null)=>{setReturnView(view==='saved'?'saved':'catalog');setDetailOfferId(offerId);setPublicBranchId(branchId);setPublicOfferId(offerId);setSelected(null);setView('public-store');};
  useEffect(()=>{validDetail.current=null;if(!detailOfferId||!contextReady||!['catalog','saved'].includes(view)){setSelected(null);return;}const controller=new AbortController();const key=searchKey;void api<SearchResult>('fitment/search','POST',{vehicleId:activeVehicle?.id??null,vehicleVersion:activeVehicle?.version??null,city:city||null,query,category,brand,stockOnly,requestedQuantity,condition,partKind,offerId:detailOfferId},{signal:controller.signal}).then(result=>{if(!controller.signal.aborted&&currentSearch.current===key){const offer=[...result.offers,...(result.unknownOffers??[]),...(result.taxUnspecifiedOffers??[])].find(o=>o.id===detailOfferId)??null;validDetail.current=offer?{id:offer.id,key}:null;setSelected(offer);}}).catch(()=>{if(!controller.signal.aborted)setSelected(null);});return()=>controller.abort();},[detailOfferId,searchKey,view]);
  useEffect(()=>{if(pendingGarage&&garage&&!vehicleGarage.busy){setGarageAdd(true);setGarageOpen(true);setPendingGarage(false);}},[pendingGarage,garage,vehicleGarage.busy]);
  const openGarage=(add=false)=>{if(!eligibleVehicleOwner){setPendingGarage(true);setProfilesOpen(true);return;}setGarageAdd(add);setGarageOpen(true);};
  const selectVehicle=async(id:string|null,nextCity:string|null)=>{
    setSelected(null);setAckOffer(null);setCheckStore(null);setCartError('');
    const vehicleChanged=id!==(activeVehicle?.id??null);const cityChanged=(nextCity??'')!==city;
    if(eligibleVehicleOwner)await vehicleGarage.select(id,nextCity);
    else{setGuestCity(nextCity??'');writeLocal('nurtech.searchCity',nextCity??'');}
    if(vehicleChanged)setContextNotice('vehicle');else if(cityChanged)setContextNotice('city');
  };
  const changeCity=(value:string)=>{void selectVehicle(activeVehicle?.id??null,value||null).catch(()=>{});};

  if(selectionDraftAccount.current!==accountKey){selectionDraftAccount.current=accountKey;selectionDrafts.current={};}
  if(messageDrafts.current.accountId!==accountKey)messageDrafts.current={accountId:accountKey,entries:{}};
  useEffect(()=>{
    let active=true;setCart(null);
    if(eligibleVehicleOwner) void api<{cart:Cart}>('cart').then(r=>{if(active)setCart(r.cart);}).catch(()=>{});
    return()=>{active=false;};
  },[accountKey,eligibleVehicleOwner]);
  const addOffer = async (offer:Offer, acknowledged=false) => {
    const capturedKey=searchKey;const capturedVehicle=activeVehicle;const detailIsCurrent=validDetail.current?.id===offer.id&&validDetail.current.key===searchKey;
    closeDetail();setCartError('');setCartToast(false);
    if(offer.price===null){requestCheck({id:offer.organizationId,name:offer.storeName,city:offer.city,branchId:offer.branchId,branch:offer.branch,offerId:offer.id},offer.partNumber);return;}
    if(!contextReady||!searchResult||(!searchResult.offers.some(item=>item.id===offer.id)&&!detailIsCurrent)||(capturedVehicle&&!['source_confirmed','seller_confirmed'].includes(offer.fitment?.status??''))){setCartError('FITMENT_CONFIRMATION_REQUIRED');return;}
    if(!eligibleVehicleOwner){if(!data?.user)saveGuestIntent({id:crypto.randomUUID(),offer,city,query,createdAt:Date.now()});setProfilesOpen(true);return;}
    if(!hasOrderVin(capturedVehicle?.vin)){setCartError('ORDER_VIN_REQUIRED');openGarage(!garage?.vehicles.length);return;}
    if(['unknown','preorder'].includes(offer.stockStatus)&&!acknowledged){setAckOffer(offer);setStockAcknowledged(false);return;}
    setCartBusy(true);
    try {
      const current=await api<{cart:Cart}>('cart');
      if(currentSearch.current!==capturedKey){setCartError('VEHICLE_VERSION_CONFLICT');return;}
      const result=await api<{cart:Cart}>('cart/items','POST',{offerId:offer.id,quantity:offer.purchaseTerms?.salePacks??offer.minimumSalePacks??1,reviewedOffer:{id:offer.id,branch:offer.branch??null,partNumber:offer.partNumber,brand:offer.brand,category:offer.category,comparisonIdentity:offer.comparisonIdentity??null,price:offer.price,currency:offer.currency,vatIncluded:offer.vatIncluded,stockStatus:offer.stockStatus,quantity:offer.quantity,salePackQuantity:offer.salePackQuantity??1,minimumSalePacks:offer.minimumSalePacks??1,partKind:offer.partKind??'unspecified'},expectedVersion:current.cart.version,...(capturedVehicle?{vehicleId:capturedVehicle.id,vehicleVersion:capturedVehicle.version}:{}),...(acknowledged?{availabilityAcknowledged:true}:{})});
      if(currentSearch.current===capturedKey){setCart(result.cart);saveGuestIntent(null);setAckOffer(null);setCartToast(true);setTimeout(()=>setCartToast(false),5000);}
    }catch(e){setCartError(e instanceof ApiError?e.code:'connectionError');}
    finally{setCartBusy(false);}
  };
  useEffect(() => {
    setFavoritesReady(false);
    if(!personalMode){setFavorites([]);setFavoritesReady(true);return;}
    try { const saved: unknown = JSON.parse(readLocal(`nurtech.saved.${accountId}`) ?? '[]'); const migrated = Array.isArray(saved) ? [...new Set(saved.filter(x => typeof x === 'string').map(x => { const offer = data?.offers.find(o => o.id === x); return offer ? partIdentity(offer) : x; }))] : []; setFavorites(migrated); if(data) writeLocal(`nurtech.saved.${accountId}`, JSON.stringify(migrated)); } catch { setFavorites([]); }
    setFavoritesReady(true);
  }, [accountKey, data,personalMode]);
  const toggleFavorite = (offer: Offer) => {if(!eligibleVehicleOwner){setScopeError(data?.user?wn.savePersonal:'');setProfilesOpen(true);return;}const id=partIdentity(offer); const next = favorites.includes(id) ? favorites.filter(x => x !== id) : [...favorites, id]; setFavorites(next); writeLocal(`nurtech.saved.${accountId}`, JSON.stringify(next)); };
  const offers = searchResult?.offers ?? [];
  const categories = ['filters','oils','brakes','engine','electrical','suspension'];
  const categoryLabel = (c: string) => c === 'filters' ? t('filters') : c === 'oils' ? v('oil') : t(c);
  const cities = Array.from(new Set(['Riyadh','Jeddah','Dammam',...(data?.organizations??[]).map(o=>o.city)])).sort();
  const brands = Array.from(new Set([...(data?.offers??offers).map(o => o.brand),...(brand?[brand]:[])])).sort();
  const visible = useMemo(() => offers.filter(o=>view!=='saved'||favorites.includes(partIdentity(o))),[offers,view,favorites]);
  const reset = () => { setQuery(''); setQueryInput(''); setBrand(''); setCategory(''); setStockOnly(false);setCondition('');setPartKind('');setRequestedQuantity(1);setQuantityInput('1');closeDetail(); };
  const go = (next: typeof view) => {closeDetail();if(next==='store'&&activeWorkspace?.kind!=='store'){const stores=workspaceState?.workspaces.filter(w=>w.kind==='store')??[];if(stores.length===1){void switchWorkspace(stores[0].key);return;}if(stores.length>1){setScopeError(wn.chooseStore);setProfilesOpen(true);return;}setRegistrationKind('store');setProfilesOpen(false);setView('register');return;}setView(next);setSelectedOrderId(null);setSelectedRequestId(null);setWorkContext(next==='store'||next==='seller');if(next==='fitment'){setFitmentContext('buyer');setSelectedRequestId(null);} };
  const openOrder=(id:string,context:'buyer'|'seller')=>{setSelectedRequestId(null);setSelectedOrderId(id);setWorkContext(context==='seller');setView(context==='seller'?'seller':'orders');};
  const submitSearch = (e: FormEvent) => { e.preventDefault(); if(!contextReady)return; closeDetail();setSearchRevision(n=>n+1);setQuery(queryInput.trim()); setView('catalog'); };
  const clearWorkspaceView=()=>{
    setGarageOpen(false);setSelected(null);setAckOffer(null);setCheckStore(null);setFitmentSearch(null);
    setPendingGarage(false);setCart(null);setCartError('');setCartToast(false);
    setSelectedOrderId(null);setSelectedRequestId(null);setMessageTarget(null);setProductTarget(null);setProductContact(old=>old?.accountId==='guest'?old:null);setContextNotice(null);setCheckSent(false);
    setScopeError('');selectionDrafts.current={};messageDrafts.current={accountId:'switching',entries:{}};
  };
  const switchWorkspace=async(workspaceKey:string,destination?:View)=>{
    if(profileBusy||cartBusy||messagingBusy)return;
    setProfileBusy(true);clearWorkspaceView();
    try{await api('workspaces/switch','POST',{workspaceKey});await load(destination??'home');setProfilesOpen(false);}
    catch(e){setScopeError(wn.workspaceError);setProfilesOpen(true);}
    finally{setProfileBusy(false);}
  };
  const switchBranch=async(branchId:string|null)=>{if(profileBusy||cartBusy||messagingBusy)return;setProfileBusy(true);clearWorkspaceView();try{await api('workspaces/branch-context','POST',{branchId});await load();}catch(e){setScopeError(e instanceof ApiError?t(e.code):wn.workspaceError);}finally{setProfileBusy(false);}};
  const changeAccount = async (persona: Persona | null) => {
    setProfileBusy(true);setError('');setQuery('');setQueryInput('');setBrand('');if(!persona||data?.user)saveGuestIntent(null);clearWorkspaceView();
    try{await api('session',persona?'POST':'DELETE',persona?{persona}:undefined);await load('home');setProfilesOpen(false);}
    catch(e){setError(e instanceof ApiError?e.code:'connectionError');}
    finally{setProfileBusy(false);}
  };
  const finishRegistration=async(state?:WorkspaceState)=>{setProfileBusy(true);setQuery('');setQueryInput('');setBrand('');clearWorkspaceView();try{await load(state?.active.kind==='workshop'?'organization':state?.active.organizationId?'branches':'home');}finally{setProfileBusy(false);}};
  const startRegistration=(kind?:Participant)=>{setRegistrationKind(kind);setProfilesOpen(false);setView('register');};
  const restoreNavigation=async(next:NavigationState)=>{
    setView(next.view);setQuery(next.query);setQueryInput(next.query);setBrand(next.brand);setCategory(next.category);setStockOnly(next.stockOnly);setSort('priceLow');setPublicBranchId(next.publicBranchId??null);setPublicOfferId(next.publicOfferId??null);setReturnView(next.returnView==='saved'?'saved':'catalog');setDetailOfferId(next.detailOfferId??next.publicOfferId??null);setRequestedQuantity(next.requestedQuantity??1);setQuantityInput(String(next.requestedQuantity??1));setCondition(next.condition??'');setPartKind(next.partKind??'');setSellerTab(next.sellerTab as SellerTab);
    setSelectedOrderId(next.orderId);setSelectedRequestId(next.requestId);const context=activeWorkspace?.kind==='store'?'seller':'buyer';setFitmentContext(context);setMessageMode(next.orderId?'orders':'products');setMessageTarget(next.view==='messages'&&next.orderId?{orderId:next.orderId,context}:null);
    if(eligibleVehicleOwner){const id=next.vehicleId&&garage?.vehicles.some(car=>car.id===next.vehicleId)?next.vehicleId:null;if(id!==(activeVehicle?.id??null)||next.city!==city)try{await selectVehicle(id,next.city||null);}catch{}}
    else{setGuestCity(next.city);}
  };
  useNavigationHistory({view,query,brand,category,stockOnly,sort,city,vehicleId:activeVehicle?.id??null,orderId:selectedOrderId,requestId:selectedRequestId,sellerTab,publicBranchId,publicOfferId,detailOfferId,returnView,requestedQuantity,condition,partKind},accountId,contextReady&&!vehicleGarage.busy,contextReady&&!searching,restoreNavigation);
  const money = (value:string|null|undefined)=>formatMoney(value,locale);
  const date = (value:string)=>formatDate(value,locale);
  const activeFilters = Boolean(query || brand || category || stockOnly||condition||partKind||requestedQuantity!==1);
  const DirectionArrow = locale === 'ar' ? ArrowLeft : ArrowRight;
  const CatalogTitle = view==='saved'||query ? 'h1' : 'h2';
  const sellerArea=activeWorkspace?.kind==='store';
  const desk=storeDeskCopy(locale);const storeArea=storeSection(view,sellerTab);
  const openStoreTab=(tab:SellerTab)=>{setSellerTab(tab);go('store');};
  const workArea=Boolean(activeWorkspace&&activeWorkspace.kind!=='personal');
  const positiveFitment=(offer:Offer)=>!activeVehicle||['source_confirmed','seller_confirmed'].includes(offer.fitment?.status??'');
  const requestCheck=(store:CheckStore,part=query)=>{if(!eligibleVehicleOwner){setProfilesOpen(true);return;}if(!hasOrderVin(activeVehicle?.vin)){setCartError('ORDER_VIN_REQUIRED');openGarage(!garage?.vehicles.length);return;}setCheckQuery(part);setCheckStore(store);setCheckSent(false);};
  return <div className={`app-shell buyer-update native-app audit-update ${view==='messages'&&data?.user?'messaging-view':''} ${workArea?'seller-mode':''} ${sellerArea?'store-mode':''}`} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
    <div className="demo-strip"><span className="demo-dot"/><strong>{t('demo')}</strong><span>{t('demoNote')}</span></div>
    <a className="skip-link" href="#main-content">{locale==='ar'?'انتقل إلى المحتوى':locale==='ru'?'Перейти к содержимому':'Skip to content'}</a>
    <header className="site-header"><div className="header-inner"><button className="brand" onClick={()=>go('catalog')} aria-label={locale==='ar'?'غيارو':'Ghiyaro'}><Mark/><span><b>{locale==='ar'?'غيارو':'Ghiyaro'}<span className="brand-period">.</span></b><small>{locale==='ar'?'من NurTech':locale==='ru'?'от NurTech':'by NurTech'}</small></span></button>
      <div className="header-actions"><InstallApp locale={locale} request={installRequest}/><AppearanceControl locale={locale}/>{!workArea&&view!=='register'&&<button className={`header-cart ${view==='cart'?'active':''}`} aria-label={`${t('cart')} · ${cart?.items.length??0}`} onClick={()=>go('cart')}><ShoppingBag size={21}/>{Boolean(cart?.items.length)&&<span>{formatNumber(cart!.items.length,locale)}</span>}</button>}<div className="language-switch" aria-label={t('teamLanguage')}><button lang="ar" onClick={()=>setLocale('ar')} aria-pressed={locale==='ar'}>عربي</button><span/><button lang="en" onClick={()=>setLocale('en')} aria-pressed={locale==='en'}>EN</button><span/><button lang="ru" title={t('teamPreview')} aria-label={t('teamPreview')+' · RU'} onClick={()=>setLocale('ru')} aria-pressed={locale==='ru'}>RU</button></div><button className="account-button" disabled={cartBusy||profileBusy||messagingBusy} aria-label={wn.account} onClick={()=>setProfilesOpen(true)}><UserRound size={18}/><span>{data?.user ? data.user.name : wn.register}</span><ChevronDown size={14}/></button></div>
    </div></header>
    {!(activeWorkspace?.kind==='workshop'&&['workshop','organization'].includes(view))&&<AppNavigation locale={locale} kind={activeWorkspace?.kind??'personal'} sellerTab={sellerTab} view={garageOpen?'vehicles':profilesOpen?'account':view} unread={personalMode?hasUnread:storeProductUnread} busy={cartBusy||profileBusy||messagingBusy} onNavigate={action=>{if(action==='inventory')openStoreTab('inventory');else if(action==='orders'&&activeWorkspace?.kind==='store')openStoreTab('work');else if(action==='settings')openStoreTab('store');else if(action==='vehicles')openGarage(false);else if(action==='account')setProfilesOpen(true);else if(action==='messages'){setMessageMode('products');go('messages');}else go(action);}}/>}
    {view!=='messages'&&!(sellerArea&&storeArea==='orders')&&data?.user&&workspaceState&&activeWorkspace?.organizationId&&<div className="content-width store-branch-context"><BranchSelector locale={locale} state={workspaceState} compact busy={profileBusy||cartBusy||messagingBusy} onChange={id=>void switchBranch(id)}/></div>}

    <main id="main-content" tabIndex={-1}>
      {sellerArea&&storeArea==='settings'&&<StoreSectionNavigation locale={locale} section={storeArea} view={view} tab={sellerTab} messageMode={messageMode} onTab={openStoreTab} onView={go} onMessages={mode=>{setMessageMode(mode);setMessageTarget(null);setProductTarget(null);go('messages');}}/>}
      {view!=='messages'&&storeProductUnread&&!sellerArea&&<div className="content-width product-message-tabs"><button className="secondary-button" onClick={()=>{setSelectedRequestId(null);setMessageMode('products');setMessageTarget(null);setView('messages');}}><MessageSquare size={18}/>{pm.products}<span className="reply-dot" aria-label={pm.unread}/></button></div>}
      {profileBusy?<div className="content-width loading-state" role="status">{t('profileBusy')}</div>:<>
      {(activeWorkspace?.accessLost||activeWorkspace?.branchAccessLost)&&<div className="content-width error-box" role="alert">{activeWorkspace?.branchAccessLost?t('BRANCH_ACCESS_REVOKED'):wn.lost}<button onClick={()=>setProfilesOpen(true)}>{wn.switch}</button></div>}
      {guestIntent&&data?.user&&(!guestIntent.accountId||guestIntent.accountId===accountId)&&view!=='register'&&<GuestCartContinuation key={guestIntent.id} intent={guestIntent} accountId={accountId} personal={personalMode&&data.user.role!=='operator'} locale={locale} onPersonal={()=>void switchWorkspace('personal')} onCancel={()=>{setQuery(guestIntent.query);setQueryInput(guestIntent.query);saveGuestIntent(null);setView('catalog');}} onDone={(next,added)=>{setCart(next);saveGuestIntent(null);setCartToast(added);setView('cart');}}/>}
      {view==='public-store'&&<PublicStoreWorkspace key={accountKey} canSave={personalMode} onChoose={chooseStoreOffer} locale={locale} branchId={publicBranchId??""} offerId={publicOfferId} requestedQuantity={requestedQuantity} onBranch={id=>{setPublicBranchId(id);setPublicOfferId(null);setDetailOfferId(null);}} onBack={()=>{setSearchRevision(n=>n+1);setView(returnView);}}/>}
      {view==='login'&&<LoginWorkspace locale={locale} onComplete={finishRegistration} onRegister={()=>startRegistration()} onCancel={()=>setView('catalog')}/>}
      {view==='branches'&&workspaceState&&activeWorkspace?.organizationId&&<BranchWorkspace key={accountKey} locale={locale} state={workspaceState} onRefresh={()=>load()} onBack={()=>setView(workspaceHome(data?.user??null))}/>}
      {view==='register'&&<RegistrationWorkspace key={accountId} locale={locale} user={data?.user??null} initialKind={registrationKind} onComplete={finishRegistration} onCancel={()=>{if(guestIntent){setQuery(guestIntent.query);setQueryInput(guestIntent.query);saveGuestIntent(null);setView('catalog');}else setView(workspaceHome(data?.user??null));}}/>}

      {['workshop','organization'].includes(view)&&activeWorkspace?.kind==='workshop'&&workspaceState&&<WorkshopCabinet key={accountKey} locale={locale} state={workspaceState} onChanged={()=>load()} onTeam={()=>setView('branches')} onPersonal={()=>void switchWorkspace('personal')}/>}
      {view==='organization'&&activeWorkspace?.kind!=='workshop'&&<OrganizationWorkspace key={accountKey} locale={locale} onChanged={()=>load()} onBrowseParts={()=>setView('catalog')} onBackToPersonal={()=>void switchWorkspace('personal')} onOpenStore={sellerArea&&activeWorkspace?.status==='active'?()=>setView('store'):undefined}/>}
      {sellerArea&&view==='partners'&&<WorkshopStoreExtension key={`store-partners-${accountKey}`} locale={locale} permissions={activeWorkspace.permissions}/>}

      {view==='reviews'&&<OperatorReviewWorkspace locale={locale} onChanged={()=>load()}/>}
      {workArea&&!sellerArea&&view==='catalog'&&<div className="content-width organization-search-notice"><p>{wn.browseOnly}</p><button className="secondary-button" onClick={()=>void switchWorkspace('personal')}>{wn.personalAction}</button><button className="text-button" onClick={()=>setView(workspaceHome(data?.user??null))}>{wn.back}</button></div>}

      {!workArea&&['orders','fitment'].includes(view)&&<nav className="content-width buyer-request-hub" aria-label={b('contactHub')}><button className={view==='orders'?'active':''} onClick={()=>go('orders')}><FileText size={18}/>{b('ordersTab')}</button><button className={view==='messages'?'active':''} onClick={()=>{setMessageTarget(null);go('messages');}}><MessageSquare size={18}/>{b('messagesTab')}{hasUnread&&<span className="reply-dot" aria-label={t('unreadMessages')}/>}</button><button className={view==='fitment'?'active':''} onClick={()=>go('fitment')}><ClipboardCheck size={18}/>{b('checksTab')}</button></nav>}
      {view==='catalog'&&<section className={`buyer-search-intro ${query?'search-has-query':''}`}><div className="content-width"><div className="buyer-search-heading"><div><h1>{sellerArea?desk.catalog:b('title')}</h1><p>{sellerArea?desk.searchHint:b('intro')}</p></div>{!sellerArea&&<button className="text-button store-entry" onClick={()=>go('store')}><Store size={17}/>{t('forStores')}<DirectionArrow size={16}/></button>}</div><form className="search-form buyer-search-form" onSubmit={submitSearch}><Search size={22}/><input ref={searchInputRef} maxLength={200} type="search" aria-label={t('searchLabel')} value={queryInput} onChange={e=>setQueryInput(e.target.value)} placeholder={t('searchPlaceholder')} dir="auto"/><button type="submit" disabled={loading||profileBusy}>{t('search')}<DirectionArrow size={18}/></button></form></div></section>}
      {!workArea&&(view==='catalog'||view==='saved')&&<>
        <div className="content-width">{personalMode&&data?.user&&<SavedStores key={accountKey} locale={locale} onOpen={id=>openPublicBranch(id)}/>}</div>
        <section className="content-width vehicle-context buyer-context" aria-label={v('context')}><div className="vehicle-context-choice"><label>{b('vehicleContext')}<select value={activeVehicle?.id??''} disabled={vehicleGarage.busy||cartBusy} onChange={e=>void selectVehicle(e.target.value||null,city).catch(()=>{})}><option value="">{b('withoutVehicle')}</option>{garage?.vehicles.map(vehicle=><option value={vehicle.id} key={vehicle.id}>{vehicle.nickname} · •••• {vehicle.vinLast4}</option>)}</select></label></div><label className="vehicle-context-city">{t('city')}<select value={city} disabled={vehicleGarage.busy||cartBusy} onChange={e=>changeCity(e.target.value)}><option value="">{b('allCities')}</option>{cities.map(item=><option value={item} key={item}>{t(item)}</option>)}</select></label><button className="secondary-button buyer-add-vin" disabled={vehicleGarage.busy||cartBusy} onClick={()=>openGarage(true)}><Plus size={18}/><span>{b('addVinShort')}</span></button></section>
        {vehicleGarage.busy&&<p className="content-width vin-loading" role="status">{garage?(locale==='ar'?'جارٍ تحديث نتائج البحث…':locale==='ru'?'Обновляем результаты поиска…':'Updating search results…'):v('loading')}</p>}
        {vehicleGarage.error&&<div className="content-width error-box" role="alert">{vehicleError(locale,vehicleGarage.error)}<button onClick={()=>void vehicleGarage.load()}>{v('retry')}</button></div>}
        {contextNotice&&<div className="content-width vin-context-notice" role="status">{b(contextNotice==='city'?'cityChanged':'vehicleChanged')}<button className="icon-button" onClick={()=>setContextNotice(null)} aria-label={v('close')}><X size={18}/></button></div>}
      </>}
      {cartError&&!ackOffer&&<div className="content-width error-box cart-add-error" role="alert">{cartError==='PRICE_ON_REQUEST'?pc.priceError:cartError==='MINIMUM_PURCHASE_REQUIRED'?pc.packError:vehicleError(locale,cartError)}<button onClick={()=>setCartError('')} aria-label={t('close')}><X size={16}/></button></div>}
      {(view==='catalog'||view==='saved')&&contextReady&&<section className={`catalog-section content-width ${view==='saved'?'saved-section':''}`} ref={resultRef}>
        <div className="section-heading"><div><div className="eyebrow dark">{view==='saved'?t('saved'):t('catalog')}</div><CatalogTitle>{view==='saved'?t('savedTitle'):query?d('searchResults'):b(activeVehicle?'searchForVehicle':'generalResults')}</CatalogTitle><p>{view==='saved'?t('savedHint'):activeVehicle?v('searchHint'):b('generalHint')}</p></div><span className="result-count">{formatOfferCount(view==='saved'?visible.length:searchResult?.totalOffers??visible.length,locale)}</span></div>
        {isDemoVinSearch(query)&&<p className="vin-demo-note" role="status">{demoVinSearchNotice[locale]}</p>}{activeVehicle&&<p className="vin-demo-note">{v('demoNotice')}</p>}{view==='catalog'&&<div className="category-tabs"><button onClick={()=>setCategory('')} aria-pressed={!category} className={!category?'selected':''}><Layers3 size={18}/>{t('all')}</button>{categories.map(c=><button aria-pressed={category===c} className={category===c?'selected':''} key={c} onClick={()=>setCategory(category===c?'':c)}>{c==='brakes'?<Disc3 size={18}/>:c==='electrical'?<Zap size={18}/>:c==='suspension'?<Settings2 size={18}/>:c==='engine'?<Wrench size={18}/>:<Filter size={18}/>}{categoryLabel(c)}</button>)}</div>}
        <div className="catalog-layout"><aside className={`filter-panel ${filtersOpen?'open':''}`}><div className="filter-title"><h3><Settings2 size={17}/>{d('searchFilters')}</h3><button onClick={reset}>{t('clear')}</button></div><div className="vin-filter-vehicle"><small>{activeVehicle?v('filterContext'):b('general')}</small><strong>{activeVehicle?.nickname??b('withoutVehicle')}</strong>{activeVehicle&&<bdi dir="ltr">•••• {activeVehicle.vinLast4}</bdi>}</div><label className="field-label">{t('city')}<span className="select-wrap"><MapPin size={16}/><select value={city} disabled={vehicleGarage.busy||cartBusy} onChange={e=>changeCity(e.target.value)}><option value="">{b('allCities')}</option>{cities.map(c=><option key={c} value={c}>{t(c)}</option>)}</select><ChevronDown size={15}/></span></label><label className="field-label">{t('brand')}<span className="select-wrap"><select value={brand} onChange={e=>setBrand(e.target.value)}><option value="">{t('allBrands')}</option>{brands.map(b=><option key={b}>{b}</option>)}</select><ChevronDown size={15}/></span></label><div className="filter-divider"/><h4>{t('availability')}</h4><label className="checkbox-label"><input type="checkbox" checked={stockOnly} onChange={e=>setStockOnly(e.target.checked)}/><span>{t('inStockOnly')}</span></label><div className="filter-note"><CircleHelp size={20}/><p>{v('evidenceCaution')}</p></div></aside>
          <div className="results-area"><div className="results-toolbar"><button className="filter-toggle" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(!filtersOpen)}><Settings2 size={17}/>{d(filtersOpen?'hideFilters':'showFilters')}</button><div className="applied-filters">{query&&<button onClick={()=>{setQuery('');setQueryInput('');}}><bdi>{query}</bdi><X size={12}/><span className="sr-only">{t('clearSearch')}</span></button>}{<span className="vin-city-chip"><MapPin size={14}/>{city?t(city):b('allCities')}</span>}{brand&&<button aria-label={t('removeFilter')+': '+brand} onClick={()=>setBrand('')}>{brand}<X size={12}/></button>}{category&&<button aria-label={t('removeFilter')+': '+categoryLabel(category)} onClick={()=>setCategory('')}>{categoryLabel(category)}<X size={12}/></button>}{stockOnly&&<button aria-label={t('removeFilter')+': '+t('inStockOnly')} onClick={()=>setStockOnly(false)}>{t('in_stock')}<X size={12}/></button>}</div><span className="sort-control"><ArrowDownUp size={15}/>{pc.lowest}</span></div><p className="sort-note">{pc.basis}</p><div className="purchase-controls"><label>{pc.quantity}<input inputMode="numeric" maxLength={3} value={quantityInput} onChange={e=>{const normalized=normalizeSearch(e.target.value);if(!/^[0-9]{0,3}$/.test(normalized))return;setQuantityInput(e.target.value);const count=Number(normalized);if(count>=1&&count<=999){closeDetail();setRequestedQuantity(count);}}} onBlur={()=>setQuantityInput(String(requestedQuantity))}/></label><label>{pc.condition}<select value={condition} onChange={e=>{closeDetail();setCondition(e.target.value);}}><option value="">{pc.all}</option>{(['new','used','remanufactured'] as const).map(k=><option key={k} value={k}>{pc[k]}</option>)}</select></label><label>{pc.kind}<select value={partKind} onChange={e=>{closeDetail();setPartKind(e.target.value);}}><option value="">{pc.all}</option><option value="original">{pc.original}</option><option value="analog">{pc.analog}</option></select></label></div>{searchResult?.minPrice&&view!=='saved'&&<p className="purchase-minimum">{pc.from} <strong><bdi>{money(searchResult.minPrice)} {t('currency')}</bdi></strong> · {pc.delivery}</p>}
            {error&&<div className="error-box" role="alert">{t(error)}<button onClick={()=>void load()}>{t('retry')}</button></div>}
            {fitmentError&&<div className="error-box" role="alert">{vehicleError(locale,fitmentError)}<button onClick={()=>setSearchRevision(n=>n+1)}>{v('retry')}</button></div>}{searchResult&&searchResult.status!=='ready'&&searchResult.status!=='general'&&<div className={`vin-resolution ${searchResult.status}`}><strong>{v(searchResult.status)}</strong><p>{v(`${searchResult.status}Hint` as VehicleCopyKey)}</p><button className="text-button" onClick={()=>openGarage(false)}>{v('manage')}</button></div>}
            {searching||(!searchResult&&!fitmentError)?<div className="loading-state" aria-live="polite"><span className="spinner"/>{b('loading')}</div>:fitmentError?null:!visible.length&&searchResult?.status==='unavailable'?null:!visible.length?<div className="empty-state"><div><Bookmark size={29}/></div><h3>{view==='saved'&&!favorites.length?t('noSaved'):activeVehicle?v('empty'):b('emptyGeneral')}</h3><p>{view==='saved'&&!favorites.length?t('noSavedText'):activeVehicle?v('emptyHint'):b('emptyGeneralHint')}</p>{activeFilters&&<button className="secondary-button" onClick={reset}>{t('clear')}</button>}</div>:<div className="offer-list">{groupOffers(visible).map(group=>{
              const part=group.offers[0];
              return <section className="part-comparison" key={group.key} aria-label={`${part.brand} ${part.partNumber}`}>
                <header className="comparison-heading">
                  <div className="comparison-art"><PhotoGallery photos={part.photos} title={part.name[locale]||part.name.en} locale={locale} compact/></div>
                  <div className="comparison-part"><div className="part-brand"><bdi>{part.brand}</bdi><i/>{categoryLabel(part.category)}</div><h3>{part.name[locale]||part.name.en}</h3><div className="part-number"><bdi>{part.partNumber}</bdi><button className="copy-icon" aria-label={t('copy')} onClick={async()=>{try{await navigator.clipboard.writeText(part.partNumber);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{openDetail(part);}}}><Copy size={16}/></button></div><p className="comparison-spec">{part.comparisonIdentity?<>{d(part.comparisonIdentity.condition==='new'?'conditionNew':part.comparisonIdentity.condition==='used'?'conditionUsed':'conditionReman')} · {d('pack')}: {formatNumber(part.comparisonIdentity.packQuantity,locale)} × {d(part.comparisonIdentity.saleUnit==='set'?'saleSet':'salePiece')}</>:d('unknownSpec')}</p></div>
                  <button disabled={workArea||!favoritesReady} className={`bookmark-button ${favorites.includes(partIdentity(part))?'is-saved':''}`} aria-label={t(favorites.includes(partIdentity(part))?'unsave':'save')} aria-pressed={favorites.includes(partIdentity(part))} onClick={()=>toggleFavorite(part)}><Bookmark size={20} fill={favorites.includes(partIdentity(part))?'currentColor':'none'}/></button>
                </header>
                <div className="comparison-offers">{group.offers.slice(0,groupLimits[group.key]??5).map(o=><article className="comparison-offer" key={o.id} aria-label={o.storeName[locale]||o.storeName.en}>
                  <div className={`vin-fitment-label ${activeVehicle?(o.fitment?.status??'needs_check'):'not_checked'}`}>{activeVehicle?<CheckCircle2 size={17}/>:<CircleHelp size={17}/>}<div><strong>{activeVehicle?v(o.fitment?.status??'needs_check'):b('noFitment')}</strong></div></div><div className="comparison-store"><small className="comparison-label">{t('store')}</small><button className="store-card-link" onClick={()=>o.branchId&&openPublicBranch(o.branchId,o.id)} disabled={!o.branchId}>{o.storeName[locale]||o.storeName.en}</button><span><MapPin size={14}/>{t(o.city)}</span>{personalMode&&data?.user&&o.branchId&&<SaveStoreButton key={`${accountKey}.${o.branchId}`} locale={locale} branchId={o.branchId}/>}<span className="comparison-branch" dir="auto">{o.branch?.name}</span>{o.branch?.locationAvailable&&isMapPoint({latitude:o.branch.latitude!,longitude:o.branch.longitude!})&&<a className="direct-route" href={navigationLinks({latitude:o.branch.latitude!,longitude:o.branch.longitude!}).google} target="_blank" rel="noopener noreferrer">{locale==='ru'?'Маршрут в Google Maps':locale==='ar'?'المسار عبر Google Maps':'Directions in Google Maps'}</a>}</div>
                  <div className="comparison-price"><small className="comparison-label">{pc.total}</small><div className="price"><bdi>{o.price===null?pc.onRequest:money(o.purchaseTerms?.totalPrice??o.price)}</bdi>{o.price!==null&&<span>{t('currency')}</span>}</div><small>{pc.buy}: {o.purchaseTerms?.purchaseQuantity??1} {pc.pieces} · {o.purchaseTerms?.salePacks??1} {pc.packs}</small><small>{pc[o.partKind??'unspecified']}</small><span className="tax-label">{t(o.vatIncluded?'vat':'vatNotSpecified')}</span></div>
                  <div className="comparison-stock"><small className="comparison-label">{t('availability')}</small><div className={`stock-line ${o.stockStatus}`}><span className="stock-dot"/>{t(o.stockStatus)}</div><small>{o.quantity!==null? t('stockAmount')+': '+formatNumber(o.quantity,locale):t('unknownAmount')}</small></div>
                  <details className="comparison-extra"><summary>{d('freshness')} · {d('fulfillment')}</summary><div className="comparison-extra-content"><BranchLabel branch={o.branch} locale={locale}/><Freshness value={o.checkedAt} locale={locale} now={now}/><p>{pc.perPack}: <bdi>{money(o.price)} {t('currency')}</bdi> · {pc.minimum}: {o.minimumSalePacks??1}</p><p>{d('toConfirm')} · {d('deliveryUnknown')}</p><p>{activeVehicle?v(o.fitment?.status==='seller_confirmed'?'evidenceSeller':'evidenceDemo'):b('chooseVehicleHint')}</p></div></details>
                  <div className="comparison-actions"><button className="secondary-button" onClick={()=>openDetail(o)}>{d('details')}<DirectionArrow size={16}/></button></div>
                </article>)}{group.offers.length>(groupLimits[group.key]??5)&&<button className="secondary-button comparison-more" onClick={()=>setGroupLimits(current=>({...current,[group.key]:(current[group.key]??5)+5}))}>{pc.more} · {formatOfferCount(group.offers.length-(groupLimits[group.key]??5),locale)}</button>}</div>
              </section>;
            })}</div>}
            {searchResult?.nextCursor&&<button className="secondary-button full" disabled={paging} onClick={()=>void loadMore()}>{paging?pc.loading:pc.more}</button>}
            {Boolean(searchResult?.taxUnspecifiedOffers?.length)&&<section className="purchase-tax-unknown"><h3>{pc.taxUnknown}</h3>{searchResult!.taxUnspecifiedOffers!.map(offer=><article key={offer.id}><strong>{offer.name[locale]||offer.name.en}</strong><bdi>{offer.brand} · {offer.partNumber} · {money(offer.purchaseTerms?.totalPrice??offer.price)} {t('currency')}</bdi><button className="text-button" onClick={()=>openDetail(offer)}>{d('details')}</button></article>)}</section>}
            {activeVehicle&&Boolean(searchResult?.unknownOffers?.length)&&<details className="buyer-unknown-offers"><summary>{b('unknownTitle')} <span>{formatNumber(searchResult!.unknownOffers!.length,locale)}</span></summary><p>{b('unknownHint')}</p><div>{searchResult!.unknownOffers!.map(offer=><article key={offer.id}><div><strong>{offer.name[locale]||offer.name.en}</strong><bdi>{offer.brand} · {offer.partNumber}</bdi><span>{offer.storeName[locale]} · {t(offer.city)}</span><small>{money(offer.price)} {t('currency')} · {v('needs_check')}</small></div><button className="secondary-button" disabled={workArea} onClick={()=>requestCheck({id:offer.organizationId,name:offer.storeName,city:offer.city,branchId:offer.branchId,branch:offer.branch},offer.partNumber)}>{v('requestCheck')}</button></article>)}</div></details>}
          </div></div>
          {searchResult&&<section className="vin-check-stores"><div><h2>{activeVehicle?v('checkStores'):b('checkStoresGeneral')}</h2><p>{activeVehicle?v('checkStoresHint'):b('checkStoresGeneralHint')}</p></div>{checkSent&&<div className="notice" role="status">{b('requestSent')}<button className="text-button" onClick={()=>go('fitment')}>{v('myChecks')}</button></div>}<div className="vin-store-grid">{searchResult.storesForCheck.slice(0,storePreviewLimit).map(store=><article key={store.branchId??store.id}><Store size={23}/><div><h3>{store.name[locale]||store.name.en}</h3><p>{t(store.city)}</p><BranchLabel branch={store.branch} locale={locale}/><small>{activeVehicle?v('needs_check'):b('noFitment')}</small></div><button className="secondary-button" disabled={workArea} onClick={()=>requestCheck(store)}>{activeVehicle?v('requestCheck'):b('requestPart')}</button></article>)}</div>{searchResult.storesForCheck.length>storePreviewLimit&&<button className="secondary-button" onClick={()=>setStorePreviewLimit(value=>value+6)}>{pc.more}</button>}{!searchResult.storesForCheck.length&&<p>{v('noCheckStores')}</p>}</section>}
          </section>}
      {view==='fitment'&&<FitmentWorkspace onBackOrders={()=>openStoreTab('work')} key={`${accountKey}.${fitmentContext}`} locale={locale} user={data?.user??null} initialContext={fitmentContext} initialRequestId={selectedRequestId} onMessages={id=>{setSelectedRequestId(id);setSelectedOrderId(null);setProductTarget(null);setMessageTarget(null);setWorkContext(fitmentContext==='seller');setView('messages');}} onSelectRequest={setSelectedRequestId} onOpenOrder={id=>openOrder(id,fitmentContext)} onChooseAccount={()=>setProfilesOpen(true)} onBrowse={()=>{setSearchRevision(n=>n+1);go('catalog');}}/>}

      {view==='store'&&<SellerWorkspace key={accountKey} activeTab={sellerTab} onTabChange={setSellerTab} user={data?.user??null} locale={locale} onChooseAccount={()=>setProfilesOpen(true)} onOpenOrder={(id:string)=>openOrder(id,'seller')} onOpenFitment={(id?:string)=>{setSelectedRequestId(id??null);setFitmentContext('seller');setWorkContext(true);setView('fitment');}} onOpenMessages={()=>{setSelectedRequestId(null);setMessageMode('orders');setMessageTarget(null);setWorkContext(true);setView('messages');}} onBackToBuyer={()=>void switchWorkspace('personal')}/> }
      {(view==='cart'||view==='orders'||view==='seller')&&<TradingWorkspace onRepeat={item=>{setRequestedQuantity(item.quantity*(item.salePackQuantity??1));setQuantityInput(String(item.quantity*(item.salePackQuantity??1)));if(item.branchId)openPublicBranch(item.branchId,item.offerId);else chooseStoreOffer({id:item.offerId,partNumber:item.partNumber});}} key={`${accountKey}.${view}`} user={data?.user??null} locale={locale} mode={view} initialOrderId={selectedOrderId} onSelectOrder={id=>{setSelectedOrderId(id);if(!id&&view==='seller')openStoreTab('work');}} onCartChange={updateCart} onBrowse={()=>go('catalog')} onOrders={()=>go('orders')} onChooseAccount={()=>setProfilesOpen(true)} onOpenConversation={(orderId,context)=>{setSelectedRequestId(null);setMessageMode('orders');setMessageTarget({orderId,context});setWorkContext(context==='seller');setView('messages');}}/>}
      {view==='messages'&&(data?.user?<UnifiedMessages onOpenRequest={id=>{setSelectedRequestId(id);setFitmentContext(sellerArea?'seller':'buyer');setWorkContext(sellerArea);setView('fitment');}} selectionTarget={selectedRequestId} selectionDrafts={selectionDrafts} onSelection={id=>{setSelectedRequestId(id);setSelectedOrderId(null);setProductTarget(null);setMessageTarget(null);}} key={accountKey} locale={locale} user={data.user} accountKey={accountKey} context={sellerArea?'seller':'buyer'} target={messageMode==='products'?productTarget:null} orderTarget={messageMode==='orders'?messageTarget:null} onProduct={id=>{setSelectedRequestId(null);setProductTarget(id);setMessageTarget(null);setSelectedOrderId(null);setMessageMode('products');}} onOrder={target=>{setSelectedRequestId(null);setMessageTarget(target);setProductTarget(null);setSelectedOrderId(target?.orderId??null);setMessageMode('orders');}} drafts={productDrafts} orderDrafts={messageDrafts} onBusy={setMessagingBusy} canReply={!sellerArea||Boolean(activeWorkspace?.selectedBranchId)}/>:<section className="content-width product-chat-section"><h1>{pm.products}</h1><p>{pm.login}</p><button className="primary-button" onClick={()=>setProfilesOpen(true)}>{pm.choose}</button></section>)}
      </>}
    </main>
    <footer className="site-footer content-width"><div><div className="footer-brand"><Mark small/><b>{locale==='ar'?'غيارو':'Ghiyaro'}.</b></div><p>{t('footerText')}</p></div><div className="footer-meta"><span>{t('footerNote')}</span><button className="store-entry" onClick={()=>go('store')}><Store size={16}/>{b('storeEntry')}</button><button onClick={()=>setLocale(locale==='ru'?'ar':'ru')}><Globe2 size={15}/>{t('teamPreview')} · {locale==='ru'?'العربية':'RU'}</button></div></footer>
    {cartToast&&<div className="toast cart-toast" role="status"><CheckCircle2 size={18}/><span>{t('addedToCart')}</span><button onClick={()=>{go('cart');setCartToast(false);}}>{t('goCart')}<DirectionArrow size={16}/></button></div>}
    {copied&&<div className="toast" role="status"><Check size={16}/>{t('copied')}</div>}
    {garageOpen&&garage&&<VehicleWorkspace key={accountKey} locale={locale} garage={garage} busy={vehicleGarage.busy} initialAdd={garageAdd} onClose={()=>setGarageOpen(false)} onRefresh={vehicleGarage.load} onSelect={selectVehicle}/>}
    {checkStore&&contextReady&&<FitmentRequestModal key={`${activeVehicle?.id??'general'}.${activeVehicle?.version??0}.${city}.${checkStore.id}`} locale={locale} vehicle={activeVehicle??null} city={city||checkStore.city} store={checkStore} query={checkQuery} category={category} onClose={()=>setCheckStore(null)} onSent={()=>{setCheckStore(null);setCheckSent(true);}}/>}
    {selected&&contextReady&&searchResult&&<Modal closeLabel={t('close')} title={selected.name[locale]||selected.name.en} close={closeDetail}><div className="detail-hero"><PhotoGallery photos={selected.photos} title={selected.name[locale]||selected.name.en} locale={locale}/><div><span className="part-brand">{selected.brand}</span><div className="detail-price"><bdi>{selected.price===null?pc.onRequest:money(selected.purchaseTerms?.totalPrice??selected.price)}</bdi>{selected.price!==null&&<small>{t('currency')}</small>}</div><p>{t(selected.vatIncluded?'vat':'vatNotSpecified')}</p><p>{pc.buy}: {selected.purchaseTerms?.purchaseQuantity??1} {pc.pieces} · {selected.purchaseTerms?.salePacks??1} {pc.packs}</p><small>{pc.perPack}: {money(selected.price)} {t('currency')} · {pc.minimum}: {selected.minimumSalePacks??1}</small></div></div><p className="part-description">{selected.description?.[locale]}</p><div className="notice compact"><Sparkles size={17}/>{t('sampleHint')}</div><dl className="detail-list"><div><dt>{t('partNumber')}</dt><dd><bdi>{selected.partNumber}</bdi><button className="copy-icon" onClick={async()=>{try{await navigator.clipboard.writeText(selected.partNumber);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{}}} aria-label={t('copy')}><Copy size={15}/></button></dd></div><div><dt>{t('store')}</dt><dd><button className="store-card-link" disabled={!selected.branchId} onClick={()=>selected.branchId&&openPublicBranch(selected.branchId,selected.id)}>{selected.storeName[locale]} · {pc.branch}</button></dd></div><div><dt>{t('city')}</dt><dd>{t(selected.city)}<BranchLabel branch={selected.branch} locale={locale}/>{selected.branch?.locationAvailable&&isMapPoint({latitude:selected.branch.latitude!,longitude:selected.branch.longitude!})&&<a className="direct-route" href={navigationLinks({latitude:selected.branch.latitude!,longitude:selected.branch.longitude!}).google} target="_blank" rel="noopener noreferrer">Google Maps</a>}</dd></div><div><dt>{t('availability')}</dt><dd>{t(selected.stockStatus)}</dd></div><div><dt>{t('stockAmount')}</dt><dd>{selected.quantity===null?t('unknownAmount'):formatNumber(selected.quantity,locale)}</dd></div><div><dt>{t('checked')}</dt><dd><Freshness value={selected.checkedAt} locale={locale} now={now}/></dd></div><div><dt>{d('fulfillment')}</dt><dd>{d('toConfirm')}</dd></div><div><dt>{d('deliveryUnknown')}</dt><dd>{d('toConfirm')}</dd></div></dl><div className={`vin-fitment-detail ${selected.fitment?.status??'needs_check'}`}><strong>{activeVehicle?v(selected.fitment?.status??'needs_check'):b('noFitment')}</strong><p>{activeVehicle?v(selected.fitment?.status==='seller_confirmed'?'evidenceSeller':'evidenceDemo'):b('generalCart')}</p>{selected.fitment?.evidence.map(evidence=><p key={evidence.id}><small>{evidence.authorName??v('sourceData')} · {formatDate(evidence.checkedAt,locale)} · <bdi>{evidence.dataVersion}</bdi></small></p>)}</div><p className="detail-caution"><CircleHelp size={18}/>{v('evidenceCaution')}</p><button className="primary-button full product-contact-button" disabled={workArea||searching||messagingBusy} onClick={()=>{setProductContact({accountId,snapshot:{offerId:selected.id,name:selected.name,brand:selected.brand,partNumber:selected.partNumber,price:selected.price,currency:selected.currency,vatIncluded:selected.vatIncluded,stockStatus:selected.stockStatus,checkedAt:selected.checkedAt??'',quantity:selected.purchaseTerms?.purchaseQuantity??requestedQuantity,photos:selected.photos??[],storeName:selected.storeName,branch:selected.branch!,vehicle:activeVehicle?{nickname:activeVehicle.nickname,details:activeVehicle.details,vinLast4:activeVehicle.vinLast4}:null,fitment:selected.fitment?.status??'not_checked'},vehicleId:activeVehicle?.id??null,vehicleVersion:activeVehicle?.version??null});closeDetail();}}><MessageSquare size={18}/>{pm.contact}</button><button className="primary-button full" disabled={workArea||cartBusy||searching||selected.stockStatus==='out_of_stock'||!positiveFitment(selected)||(!selected.vatIncluded&&selected.price!==null)} onClick={()=>void addOffer(selected)}><ShoppingBag size={18}/>{selected.price===null?pc.askPrice:t(selected.stockStatus==='out_of_stock'?'out_of_stock':'addToCart')}</button><button className="secondary-button full detail-save" disabled={workArea} onClick={()=>toggleFavorite(selected)}><Bookmark size={18}/>{t(favorites.includes(partIdentity(selected))?'unsave':'save')}</button></Modal>}
    {ackOffer&&contextReady&&searchResult&&<Modal closeLabel={t('close')} title={t('addUnknownTitle')} close={()=>{if(!cartBusy)setAckOffer(null);}}><p className="modal-description">{ackOffer.name[locale]} · <bdi>{ackOffer.partNumber}</bdi></p><div className="notice">{t(ackOffer.stockStatus)} — {t('unknownStock')}</div>{cartError&&<div className="error-box" role="alert">{cartError==='PRICE_ON_REQUEST'?pc.priceError:cartError==='MINIMUM_PURCHASE_REQUIRED'?pc.packError:vehicleError(locale,cartError)}</div>}<label className="checkbox-label availability-check"><input type="checkbox" checked={stockAcknowledged} onChange={e=>setStockAcknowledged(e.target.checked)}/><span>{t('acknowledgeStock')}</span></label><button className="primary-button full" disabled={!stockAcknowledged||cartBusy} onClick={()=>void addOffer(ackOffer,true)}><ShoppingBag size={18}/>{t(cartBusy?'actionBusy':'addToCart')}</button></Modal>}
    {productContact&&!profilesOpen&&<Modal closeLabel={t('close')} title={pm.contact} close={()=>{if(!messagingBusy)setProductContact(null);}}>{!data?.user?<><p>{pm.login}</p><p>{productContact.snapshot.name[locale]} · {productContact.snapshot.storeName[locale]}</p><button className="primary-button" onClick={()=>setProfilesOpen(true)}>{pm.choose}</button></>:!personalMode?<p>{pm.personal}</p>:<ProductContact key={accountKey} target={productContact} locale={locale} drafts={productDrafts} onBusy={setMessagingBusy} onSent={id=>{setSelectedRequestId(null);setProductContact(null);setProductTarget(id);setMessageMode('products');setMessageTarget(null);setSelectedOrderId(null);setWorkContext(false);setView('messages');}}/>}</Modal>}
    {profilesOpen&&<Modal closeLabel={t('close')} title={wn.account} close={()=>{if(!profileBusy){setProfilesOpen(false);saveGuestIntent(null);setPendingGarage(false);setScopeError('');}}}>
      <p className="modal-description">{wn.profileHint}</p>{workspaceState&&<p className="notice"><strong>{workspaceState.account.name}</strong> · {wn[workspaceState.active.kind]}{workspaceState.active.organizationId&&<> · {workspaceState.active.name}</>}</p>}<button className="secondary-button install-menu-button" onClick={()=>setInstallRequest(value=>value+1)}>{{ru:'Установить Ghiyaro',en:'Install Ghiyaro',ar:'تثبيت غيارو'}[locale]}</button><label className="app-language-field">{locale==='ru'?'Язык':locale==='ar'?'اللغة':'Language'}<select value={locale} onChange={e=>setLocale(e.target.value as Locale)}><option value="ar">العربية</option><option value="en">English</option><option value="ru">Русский</option></select></label>{personalMode&&<div className="app-profile-shortcuts"><button className="secondary-button" onClick={()=>{setProfilesOpen(false);go('saved');}}><Bookmark size={18}/>{t('saved')}</button><button className="secondary-button" onClick={()=>{setProfilesOpen(false);go('cart');}}><ShoppingBag size={18}/>{t('cart')}</button></div>}{guestIntent&&<div className="notice">{t('pendingCart')} <bdi>{guestIntent.offer.partNumber}</bdi></div>}
      {scopeError&&<div className="error-box" role="alert">{scopeError}</div>}
      {error&&<div className="error-box" role="alert">{t(error)}</div>}
      {workspaceState?<WorkspaceSelector locale={locale} state={workspaceState} busy={profileBusy} onSelect={key=>void switchWorkspace(key)} onCreateOrganization={()=>startRegistration('store')}/>:<button className="primary-button full" onClick={()=>startRegistration()}>{wn.register}</button>}
      {workspaceState?.active.kind==='personal'&&<InvitationInbox locale={locale} onAccepted={()=>load()}/>}
      {!workspaceState&&<button className="secondary-button full" onClick={()=>{setProfilesOpen(false);setView('login');}}>{loginCopy(locale,'submit')}</button>}
      {workspaceState?.account.initialPath&&<p className="notice">{wn.demoExitNotice}</p>}
      <div className="demo-primary-profiles"><p>{wn.demoProfiles}</p><div className="persona-list">{(['buyer','owner','workshop'] as Persona[]).map(persona=><button disabled={profileBusy} onClick={()=>void changeAccount(persona)} className="persona" key={persona}><span className="persona-icon">{persona==='buyer'?<UserRound/>:persona==='owner'?<Store/>:<Wrench/>}</span><span><b>{persona==='owner'?(locale==='ru'?'Автомагазин':locale==='ar'?'متجر قطع غيار':'Auto parts store'):persona==='workshop'?(locale==='ru'?'Автосервис':locale==='ar'?'مركز صيانة':'Workshop'):t('buyer')}</b><small>{persona==='workshop'?(locale==='ru'?'Записи клиентов, автомобили и ремонт.':locale==='ar'?'مواعيد العملاء والسيارات والإصلاح.':'Appointments, vehicles and repairs.'):t(`${persona}Hint`)}</small></span><DirectionArrow size={19}/></button>)}</div></div>
      <details className="demo-profile-details"><summary>{locale==='ru'?'Сотрудник и оператор':locale==='ar'?'الموظف والمشرف':'Staff and operator'}</summary><div className="persona-list">{(['staff','operator'] as Persona[]).map(persona=><button disabled={profileBusy} onClick={()=>void changeAccount(persona)} className="persona" key={persona}><span><b>{t(persona)}</b><small>{t(`${persona}Hint`)}</small></span></button>)}</div></details>
      {profileBusy&&<p role="status">{t('profileBusy')}</p>}
      {data?.user&&<button className="logout-button" disabled={profileBusy} onClick={()=>void changeAccount(null)}><LogOut size={16}/>{t('logout')}</button>}
    </Modal>}
  </div>;
}
