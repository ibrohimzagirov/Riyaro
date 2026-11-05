'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowDownUp, ArrowLeft, ArrowRight, Bookmark, Building2, Check, CheckCircle2, ChevronDown, CircleHelp, Clock3, Copy, Database, Disc3, FileCheck2, Filter, Globe2, Layers3, Link2, LockKeyhole, LogOut, MapPin, Package, Search, Settings2, ShieldCheck, ShoppingBag, FileText, MessageSquare, Sparkles, Store, Truck, UserRound, UsersRound, Wrench, X, Zap } from 'lucide-react';
import { normalizeSearch, translate, type Locale } from '@/lib/i18n';
import { api, ApiError, readLocal, writeLocal, type FieldError } from './client-api';
import TradingWorkspace, { type Cart } from './TradingWorkspace';
import MessagesWorkspace, { type MessageDraftStore, type MessageTarget } from './MessagesWorkspace';

type Localized = { ar: string; en: string; ru: string };
type Offer = { id: string; partNumber: string; brand: string; name: Localized; category: string; price: string; currency: 'SAR'; quantity: number | null; stockStatus: 'in_stock' | 'out_of_stock' | 'unknown' | 'preorder'; city: string; storeName: Localized; organizationId: string; checkedAt: string; vatIncluded: boolean };
type Persona = 'buyer' | 'owner' | 'staff' | 'operator';
type User = { id: string; name: string; role: Persona; organizationId: string | null };
type StoreDraft = { id: string; organizationId: string; name: string; city: string; publicPhone: string; description: string; status: string; updatedAt: string };
type Connector = { id: string; type: string; status: string; realCrmConnected: boolean; publicationEnabled: boolean; lastImportAt: string | null; privateOfferCount: number; privateOffers: Offer[]; sampleRecords: unknown[] };
type Preview = { previewId: string; valid: boolean; total: number; accepted: number; rejected: number; errors: { row: number; field: string; code: string }[]; records: unknown[] };
type Bootstrap = { user: User | null; demo: boolean; offers: Offer[]; organizations: { id: string; name: Localized; city: string }[]; connector: Connector | null };
function partIdentity(offer: Offer): string { return JSON.stringify([normalizeSearch(offer.brand), normalizeSearch(offer.partNumber)]); }
function Mark({ small = false }: { small?: boolean }) { return <span className={`brand-mark ${small ? 'small' : ''}`} aria-hidden="true"><span /><span /><span /></span>; }
function PartArt({ category, large = false }: { category: string; large?: boolean }) {
  if (category === 'brakes') return <svg className={large ? 'part-svg large' : 'part-svg'} viewBox="0 0 160 140" aria-hidden="true"><defs><linearGradient id={large ? 'disc-lg' : 'disc'} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#e4e8e6" /><stop offset="1" stopColor="#7d9189" /></linearGradient></defs><ellipse cx="80" cy="112" rx="53" ry="10" fill="#173b2d" opacity=".08"/><g transform="translate(80 66) rotate(-22)"><ellipse rx="53" ry="49" fill="#637b70"/><ellipse cy="-5" rx="53" ry="49" fill={`url(#${large ? 'disc-lg' : 'disc'})`} stroke="#779084" strokeWidth="2"/><ellipse cy="-5" rx="35" ry="32" fill="none" stroke="#bdc9c3" strokeWidth="1.5"/><ellipse cy="-5" rx="20" ry="18" fill="#90a79b" stroke="#718e7e" strokeWidth="2"/><ellipse cy="-5" rx="9" ry="8" fill="#254e3b"/>{[0,60,120,180,240,300].map(n=><circle key={n} cx={Math.cos(n*Math.PI/180)*42} cy={Math.sin(n*Math.PI/180)*38-5} r="2.5" fill="#718c7d"/>)}</g><path d="M115 39q26 18 10 53l-18-6q12-24-7-38z" fill="#c7da7a" stroke="#8fa74b" strokeWidth="2"/></svg>;
  if (category === 'electrical') return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><ellipse cx="80" cy="114" rx="45" ry="8" fill="#173b2d" opacity=".08"/><path d="M42 46l63-8 16 16v53l-63 10-16-15z" fill="#456b57"/><path d="M42 46l16 15 63-7-16-16z" fill="#8ca393"/><path d="M58 61v56l63-10V54z" fill="#294e3b"/><path d="M55 43v-9h14v8M92 38v-9h14v8" fill="#bed07b"/><path d="M85 70l-12 20h12l-4 15 20-25H89l8-13z" fill="#d9e894"/></svg>;
  if (category === 'suspension') return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><g transform="rotate(24 80 70)"><rect x="75" y="13" width="10" height="109" rx="5" fill="#94a69a"/><rect x="66" y="38" width="28" height="67" rx="7" fill="#456b57"/>{[36,48,60,72,84].map(y=><path key={y} d={`M57 ${y}q46-12 46 0t-46 12`} fill="none" stroke="#bed07b" strokeWidth="6"/>)}<circle cx="80" cy="16" r="8" fill="none" stroke="#456b57" strokeWidth="7"/><circle cx="80" cy="122" r="8" fill="none" stroke="#456b57" strokeWidth="7"/></g></svg>;
  return <svg className="part-svg" viewBox="0 0 160 140" aria-hidden="true"><ellipse cx="80" cy="115" rx="37" ry="8" fill="#173b2d" opacity=".08"/><path d="M49 43v61q31 25 62 0V43z" fill="#a9bba9"/><path d="M54 43v61M63 45v65M72 46v66M81 47v65M90 45v66M99 43v64M107 43v61" stroke="#728d75" strokeWidth="3"/><ellipse cx="80" cy="43" rx="31" ry="15" fill="#d5dfb3" stroke="#8ea277" strokeWidth="3"/><ellipse cx="80" cy="43" rx="13" ry="6" fill="#45634d"/><path d="M49 100v7q31 24 62 0v-7q-31 22-62 0" fill="#355d43"/></svg>;
}
function Modal({ title, close, children, wide = false }: { title: string; close: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; d?.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} className={`modal ${wide ? 'wide' : ''}`} onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }} aria-label={title}><div className="modal-inner"><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label="Close / إغلاق / Закрыть"><X size={21}/></button></div>{children}</div></dialog>;
}

export default function AutopartsApp() {
  const [locale, setLocale] = useState<Locale>('ar');
  const [localeReady, setLocaleReady] = useState(false);
  const t = useCallback((key: string) => translate(locale, key), [locale]);
  const [data, setData] = useState<Bootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<'catalog'|'saved'|'store'|'cart'|'orders'|'seller'|'messages'>('catalog');
  const [queryInput, setQueryInput] = useState('');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('');
  const [stockOnly, setStockOnly] = useState(false);
  const [sort, setSort] = useState('relevance');
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesReady, setFavoritesReady] = useState(false);
  const [selected, setSelected] = useState<Offer | null>(null);
  const [profilesOpen, setProfilesOpen] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cart, setCart] = useState<Cart|null>(null);
  const [messageTarget, setMessageTarget] = useState<MessageTarget|null>(null);
  const [messagingBusy, setMessagingBusy] = useState(false);
  const messageDrafts = useRef<MessageDraftStore>({accountId:'guest',entries:{}});
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState('');
  const [cartToast, setCartToast] = useState(false);
  const [pendingOffer, setPendingOffer] = useState<Offer|null>(null);
  const [ackOffer, setAckOffer] = useState<Offer|null>(null);
  const [stockAcknowledged, setStockAcknowledged] = useState(false);
  const updateCart = useCallback((next:Cart)=>setCart(next),[]);
  const resultRef = useRef<HTMLElement>(null);
  const load = useCallback(async () => {
    setError(''); setLoading(true);
    try { setData(await api<Bootstrap>('bootstrap')); }
    catch (e) { setError(e instanceof ApiError ? e.code : 'loadError'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); const stored = readLocal('nurtech.locale'); if (stored === 'ar' || stored === 'en' || stored === 'ru') setLocale(stored); setLocaleReady(true); }, [load]);
  useEffect(() => { if (!localeReady) return; document.documentElement.lang = locale; document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'; writeLocal('nurtech.locale', locale); }, [locale, localeReady]);
  const accountKey = data?.user?.id ?? 'guest';
  if(messageDrafts.current.accountId!==accountKey)messageDrafts.current={accountId:accountKey,entries:{}};
  useEffect(()=>{
    let active=true;setCart(null);
    if(data?.user&&data.user.role!=='operator') void api<{cart:Cart}>('cart').then(r=>{if(active)setCart(r.cart);}).catch(()=>{});
    return()=>{active=false;};
  },[accountKey,data?.user?.role]);
  const addOffer = async (offer:Offer, acknowledged=false, sessionReady=false) => {
    setSelected(null);setCartError('');setCartToast(false);
    if(!sessionReady&&(!data?.user||data.user.role==='operator')){setPendingOffer(offer);setProfilesOpen(true);return;}
    if(['unknown','preorder'].includes(offer.stockStatus)&&!acknowledged){setAckOffer(offer);setStockAcknowledged(false);return;}
    setCartBusy(true);
    try { const current=await api<{cart:Cart}>('cart');const result=await api<{cart:Cart}>('cart/items','POST',{offerId:offer.id,quantity:1,expectedVersion:current.cart.version,...(acknowledged?{availabilityAcknowledged:true}:{})});setCart(result.cart);setPendingOffer(null);setAckOffer(null);setCartToast(true);setTimeout(()=>setCartToast(false),5000); }
    catch(e){setCartError(e instanceof ApiError?e.code:'connectionError');}
    finally{setCartBusy(false);}
  };
  useEffect(() => {
    setFavoritesReady(false);
    try { const saved: unknown = JSON.parse(readLocal(`nurtech.saved.${accountKey}`) ?? '[]'); const migrated = Array.isArray(saved) ? [...new Set(saved.filter(x => typeof x === 'string').map(x => { const offer = data?.offers.find(o => o.id === x); return offer ? partIdentity(offer) : x; }))] : []; setFavorites(migrated); if(data) writeLocal(`nurtech.saved.${accountKey}`, JSON.stringify(migrated)); } catch { setFavorites([]); }
    setFavoritesReady(true);
  }, [accountKey, data]);
  const toggleFavorite = (offer: Offer) => { const id=partIdentity(offer); const next = favorites.includes(id) ? favorites.filter(x => x !== id) : [...favorites, id]; setFavorites(next); writeLocal(`nurtech.saved.${accountKey}`, JSON.stringify(next)); };
  const offers = data?.offers ?? [];
  const categories = ['filters','brakes','engine','electrical','suspension'];
  const categoryLabel = (c: string) => c === 'filters' ? ({ar:'الفلاتر',en:'Filters & fluids',ru:'Фильтры'}[locale]) : t(c);
  const cities = Array.from(new Set(offers.map(o => o.city))).sort();
  const brands = Array.from(new Set(offers.map(o => o.brand))).sort();
  const visible = useMemo(() => {
    const q = normalizeSearch(query);
    const rows = offers.filter(o => (!q || normalizeSearch([o.partNumber, o.brand, o.name.ar, o.name.en, o.name.ru].join(' ')).includes(q)) && (!city || o.city === city) && (!brand || o.brand === brand) && (!category || o.category === category) && (!stockOnly || o.stockStatus === 'in_stock') && (view !== 'saved' || favorites.includes(partIdentity(o))));
    rows.sort((a,b) => sort === 'priceLow' ? Number(a.price)-Number(b.price) : sort === 'priceHigh' ? Number(b.price)-Number(a.price) : sort === 'newest' ? Date.parse(b.checkedAt)-Date.parse(a.checkedAt) : Number(normalizeSearch(b.partNumber) === q)-Number(normalizeSearch(a.partNumber) === q));
    return rows;
  }, [offers, query, city, brand, category, stockOnly, sort, view, favorites]);
  const reset = () => { setQuery(''); setQueryInput(''); setCity(''); setBrand(''); setCategory(''); setStockOnly(false); };
  const go = (next: typeof view) => { setView(next); if (next === 'saved') reset(); };
  const submitSearch = (e: FormEvent) => { e.preventDefault(); setQuery(queryInput); setView('catalog'); resultRef.current?.scrollIntoView({behavior:'smooth',block:'start'}); };
  const changeAccount = async (persona: Persona | null) => {
    setProfileBusy(true); setError('');
    try { await api('session', persona ? 'POST' : 'DELETE', persona ? { persona } : undefined);messageDrafts.current={accountId:'switching',entries:{}};setMessageTarget(null);setView('catalog');await load(); setProfilesOpen(false);setCartError('');setCartToast(false);if(!persona||persona==='operator')setPendingOffer(null); if(pendingOffer&&persona&&persona!=='operator'){setView('catalog');await addOffer(pendingOffer,false,true);}else if(persona==='owner'||persona==='staff')setView('store');else setView('catalog'); }
    catch (e) { setError(e instanceof ApiError ? e.code : 'connectionError'); }
    finally { setProfileBusy(false); }
  };
  const money = (value: string) => new Intl.NumberFormat(locale === 'ar' ? 'ar-SA' : locale, {minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value));
  const date = (value: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-ca-gregory' : locale, {timeZone:'Asia/Riyadh',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
  const activeFilters = Boolean(query || city || brand || category || stockOnly);
  const DirectionArrow = locale === 'ar' ? ArrowLeft : ArrowRight;
  return <div className="app-shell" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
    <div className="demo-strip"><span className="demo-dot"/><strong>{t('demo')}</strong><span>{t('demoNote')}</span></div>
    <header className="site-header"><div className="header-inner"><button className="brand" onClick={()=>go('catalog')} aria-label="NurTech"><Mark/><span><b>NURTECH<span className="brand-period">.</span></b><small>{t('brandSub')}</small></span></button>
      <nav className="desktop-nav" aria-label={t('catalog')}><button className={view==='catalog'?'active':''} onClick={()=>go('catalog')}>{t('catalog')}</button><button className={view==='saved'?'active':''} onClick={()=>go('saved')}>{t('saved')}{favorites.length>0&&<span className="count-pill">{favorites.length}</span>}</button><button className={view==='orders'?'active':''} onClick={()=>go('orders')}>{t('personalOrders')}</button><button className={view==='messages'?'active':''} onClick={()=>go('messages')}>{t('messages')}</button><button className={view==='store'||view==='seller'?'active':''} onClick={()=>go('store')}>{t('forStores')}</button></nav>
      <div className="header-actions"><button className={`header-cart ${view==='cart'?'active':''}`} aria-label={`${t('cart')} · ${cart?.items.length??0}`} onClick={()=>go('cart')}><ShoppingBag size={21}/>{Boolean(cart?.items.length)&&<span>{cart!.items.length}</span>}</button><div className="language-switch" aria-label={t('teamLanguage')}><button lang="ar" onClick={()=>setLocale('ar')} aria-pressed={locale==='ar'}>عربي</button><span/><button lang="en" onClick={()=>setLocale('en')} aria-pressed={locale==='en'}>EN</button></div><button className="account-button" disabled={cartBusy||profileBusy||messagingBusy} aria-label={t(data?.user?.role ?? 'profile')} onClick={()=>setProfilesOpen(true)}><UserRound size={18}/><span>{data?.user ? t(data.user.role) : t('profile')}</span><ChevronDown size={14}/></button></div>
    </div></header>
    <nav className="mobile-nav" aria-label={t('catalog')}><button onClick={()=>go('catalog')} className={view==='catalog'?'active':''}><Search size={18}/>{t('catalog')}</button><button onClick={()=>go('saved')} className={view==='saved'?'active':''}><Bookmark size={18}/>{t('saved')}</button><button onClick={()=>go('orders')} className={view==='orders'?'active':''}><FileText size={18}/>{t('orders')}</button><button onClick={()=>go('messages')} className={view==='messages'?'active':''}><MessageSquare size={18}/>{t('messages')}</button><button onClick={()=>go('store')} className={view==='store'||view==='seller'?'active':''}><Store size={18}/>{t('forStores')}</button></nav>
    <main>
      {cartError&&!ackOffer&&<div className="content-width error-box cart-add-error" role="alert">{t(cartError)}<button onClick={()=>setCartError('')} aria-label={t('close')}><X size={16}/></button></div>}
      {view==='catalog'&&<section className="hero"><div className="hero-inner"><div className="hero-copy"><div className="eyebrow"><span/>{t('market')}</div><h1>{t('heroTitle').split('\n').map((line,i)=><span key={i}>{line}</span>)}</h1><p>{t('heroText')}</p><form className="search-form" onSubmit={submitSearch}><Search size={22}/><input aria-label={t('searchLabel')} value={queryInput} onChange={e=>setQueryInput(e.target.value)} placeholder={t('searchPlaceholder')} dir="auto"/><button type="submit">{t('search')}<DirectionArrow size={18}/></button></form><div className="search-examples"><span>{t('try')}</span>{['04152-YZZA6','04465-0K240'].map(code=><button key={code} onClick={()=>{setQueryInput(code);setQuery(code);resultRef.current?.scrollIntoView({behavior:'smooth'});}}><bdi>{code}</bdi></button>)}</div></div>
        <div className="hero-visual" aria-hidden="true"><div className="drawing-orbit orbit-one"/><div className="drawing-orbit orbit-two"/><div className="visual-cross cross-one">+</div><div className="visual-cross cross-two">+</div><div className="visual-label"><span className="tiny-line"/>{t('heroAside')}</div><div className="hero-part"><PartArt category="brakes" large/></div><div className="floating-note"><span><Check size={17}/></span><div><bdi>04465-0K240</bdi><small>{t('heroAsideText')}</small></div></div><div className="visual-coordinate">24.7136° N&nbsp; / &nbsp;46.6753° E</div></div>
      </div><div className="hero-features"><span><Layers3 size={17}/>{t('featureOne')}</span><span><Package size={17}/>{t('featureTwo')}</span><span><Clock3 size={17}/>{t('featureThree')}</span></div></section>}
      {(view==='catalog'||view==='saved')&&<section className={`catalog-section content-width ${view==='saved'?'saved-section':''}`} ref={resultRef}>
        <div className="section-heading"><div><div className="eyebrow dark">{view==='saved'?t('saved'):t('catalog')}</div><h2>{t(view==='saved'?'savedTitle':'catalogTitle')}</h2><p>{t(view==='saved'?'savedHint':'catalogHint')}</p></div><span className="result-count"><b>{visible.length}</b> {t('results')}</span></div>
        {view==='catalog'&&<div className="category-tabs"><button onClick={()=>setCategory('')} className={!category?'selected':''}><Layers3 size={18}/>{t('all')}</button>{categories.map(c=><button className={category===c?'selected':''} key={c} onClick={()=>setCategory(category===c?'':c)}>{c==='brakes'?<Disc3 size={18}/>:c==='electrical'?<Zap size={18}/>:c==='suspension'?<Settings2 size={18}/>:c==='engine'?<Wrench size={18}/>:<Filter size={18}/>}{categoryLabel(c)}</button>)}</div>}
        <div className="catalog-layout"><aside className={`filter-panel ${filtersOpen?'open':''}`}><div className="filter-title"><h3><Settings2 size={17}/>{t('filters')}</h3><button onClick={reset}>{t('clear')}</button></div><label className="field-label">{t('city')}<span className="select-wrap"><MapPin size={16}/><select value={city} onChange={e=>setCity(e.target.value)}><option value="">{t('allCities')}</option>{cities.map(c=><option key={c} value={c}>{t(c)}</option>)}</select><ChevronDown size={15}/></span></label><label className="field-label">{t('brand')}<span className="select-wrap"><select value={brand} onChange={e=>setBrand(e.target.value)}><option value="">{t('allBrands')}</option>{brands.map(b=><option key={b}>{b}</option>)}</select><ChevronDown size={15}/></span></label><div className="filter-divider"/><h4>{t('availability')}</h4><label className="checkbox-label"><input type="checkbox" checked={stockOnly} onChange={e=>setStockOnly(e.target.checked)}/><span>{t('inStockOnly')}</span></label><div className="filter-note"><CircleHelp size={20}/><p>{t('noAutomaticFit')}</p></div></aside>
          <div className="results-area"><div className="results-toolbar"><button className="filter-toggle" onClick={()=>setFiltersOpen(!filtersOpen)}><Settings2 size={17}/>{t(filtersOpen?'hideFilters':'showFilters')}</button><div className="applied-filters">{query&&<button onClick={()=>{setQuery('');setQueryInput('');}}><bdi>{query}</bdi><X size={12}/><span className="sr-only">{t('clearSearch')}</span></button>}{city&&<button onClick={()=>setCity('')}>{t(city)}<X size={12}/></button>}{brand&&<button onClick={()=>setBrand('')}>{brand}<X size={12}/></button>}{stockOnly&&<button onClick={()=>setStockOnly(false)}>{t('in_stock')}<X size={12}/></button>}</div><label className="sort-control"><ArrowDownUp size={15}/><span>{t('sort')}</span><select value={sort} onChange={e=>setSort(e.target.value)} aria-label={t('sort')}><option value="relevance">{t('relevance')}</option><option value="priceLow">{t('priceLow')}</option><option value="priceHigh">{t('priceHigh')}</option><option value="newest">{t('newest')}</option></select></label></div>
            {error&&<div className="error-box" role="alert">{t(error)}<button onClick={()=>void load()}>{t('retry')}</button></div>}
            {loading&&!data?<div className="loading-state" aria-live="polite"><span className="spinner"/>{t('loading')}</div>:!visible.length?<div className="empty-state"><div><Bookmark size={29}/></div><h3>{t(view==='saved'&&!favorites.length?'noSaved':'noResults')}</h3><p>{t(view==='saved'&&!favorites.length?'noSavedText':'noResultsText')}</p>{activeFilters&&<button className="secondary-button" onClick={reset}>{t('clear')}</button>}</div>:<div className="offer-list">{visible.map(o=><article className="offer-card" key={o.id}><div className={`offer-art art-${o.category}`}><PartArt category={o.category}/></div><div className="offer-main"><div className="part-brand"><span>{o.brand}</span><i/>{categoryLabel(o.category)}</div><button className="offer-title" onClick={()=>setSelected(o)}>{o.name[locale] || o.name.en}</button><div className="part-number"><bdi>{o.partNumber}</bdi><button className="copy-icon" aria-label={t('copy')} onClick={async()=>{try{await navigator.clipboard.writeText(o.partNumber);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{setSelected(o);}}}><Copy size={13}/></button></div><div className="offer-store"><Store size={14}/><span>{o.storeName[locale] || o.storeName.en}</span><span className="store-city"><MapPin size={12}/>{t(o.city)}</span></div><div className={`stock-line ${o.stockStatus}`}><span className="stock-dot"/>{t(o.stockStatus)}{o.quantity!==null&&o.stockStatus==='in_stock'&&<small> · {o.quantity} {t('units')}</small>}</div></div><div className="offer-price"><button disabled={!favoritesReady} className={`bookmark-button ${favorites.includes(partIdentity(o))?'is-saved':''}`} aria-label={t(favorites.includes(partIdentity(o))?'unsave':'save')} aria-pressed={favorites.includes(partIdentity(o))} onClick={()=>toggleFavorite(o)}><Bookmark size={19} fill={favorites.includes(partIdentity(o))?'currentColor':'none'}/></button><div className="price"><bdi>{money(o.price)}</bdi><span>{t('currency')}</span></div><span className="tax-label">{o.vatIncluded?t('vat'):t('vatNotSpecified')}</span><button className="add-cart-button" disabled={cartBusy||o.stockStatus==='out_of_stock'} onClick={()=>void addOffer(o)}><ShoppingBag size={15}/>{t(o.stockStatus==='out_of_stock'?'out_of_stock':'addToCart')}</button><button className="offer-details" onClick={()=>setSelected(o)}>{t('details')}<DirectionArrow size={16}/></button><small className="checked-time"><Clock3 size={11}/>{t('checked')} {date(o.checkedAt)}</small></div></article>)}</div>}
          </div></div></section>}
      {view==='store'&&<StoreWorkspace key={accountKey} user={data?.user??null} locale={locale} chooseOwner={()=>void changeAccount('owner')} money={money} date={date} openRequests={()=>go('seller')}/>}
      {(view==='cart'||view==='orders'||view==='seller')&&<TradingWorkspace key={`${accountKey}.${view}`} user={data?.user??null} locale={locale} mode={view} onCartChange={updateCart} onBrowse={()=>go('catalog')} onOrders={()=>go('orders')} onChooseAccount={()=>setProfilesOpen(true)} onOpenConversation={(orderId,context)=>{setMessageTarget({orderId,context});go('messages');}}/>}
      {view==='messages'&&<MessagesWorkspace key={accountKey} locale={locale} user={data?.user??null} target={messageTarget} onSelect={setMessageTarget} drafts={messageDrafts} onChooseAccount={()=>setProfilesOpen(true)} onOrders={context=>go(context==='seller'?'seller':'orders')} onBusy={setMessagingBusy}/>}
    </main>
    <footer className="site-footer content-width"><div><div className="footer-brand"><Mark small/><b>NURTECH.</b></div><p>{t('footerText')}</p></div><div className="footer-meta"><span>{t('footerNote')}</span><button onClick={()=>setLocale(locale==='ru'?'ar':'ru')}><Globe2 size={15}/>{t('teamPreview')} · {locale==='ru'?'العربية':'RU'}</button></div></footer>
    {cartToast&&<div className="toast cart-toast" role="status"><CheckCircle2 size={18}/><span>{t('addedToCart')}</span><button onClick={()=>{go('cart');setCartToast(false);}}>{t('goCart')}<DirectionArrow size={16}/></button></div>}
    {copied&&<div className="toast" role="status"><Check size={16}/>{t('copied')}</div>}
    {selected&&<Modal title={selected.name[locale]||selected.name.en} close={()=>setSelected(null)}><div className="detail-hero"><PartArt category={selected.category}/><div><span className="part-brand">{selected.brand}</span><div className="detail-price"><bdi>{money(selected.price)}</bdi><small>{t('currency')}</small></div><p>{t(selected.vatIncluded?'vat':'vatNotSpecified')}</p></div></div><div className="notice compact"><Sparkles size={17}/>{t('sampleHint')}</div><dl className="detail-list"><div><dt>{t('partNumber')}</dt><dd><bdi>{selected.partNumber}</bdi><button className="copy-icon" onClick={async()=>{try{await navigator.clipboard.writeText(selected.partNumber);setCopied(true);setTimeout(()=>setCopied(false),1800);}catch{}}} aria-label={t('copy')}><Copy size={15}/></button></dd></div><div><dt>{t('store')}</dt><dd>{selected.storeName[locale]}</dd></div><div><dt>{t('city')}</dt><dd>{t(selected.city)}</dd></div><div><dt>{t('availability')}</dt><dd>{t(selected.stockStatus)}</dd></div><div><dt>{t('stockAmount')}</dt><dd>{selected.quantity??t('unknownAmount')}</dd></div><div><dt>{t('checked')}</dt><dd>{date(selected.checkedAt)}</dd></div></dl><p className="detail-caution"><CircleHelp size={18}/>{t('detailsHint')}</p><button className="primary-button full" disabled={cartBusy||selected.stockStatus==='out_of_stock'} onClick={()=>void addOffer(selected)}><ShoppingBag size={18}/>{t(selected.stockStatus==='out_of_stock'?'out_of_stock':'addToCart')}</button><button className="secondary-button full detail-save" onClick={()=>toggleFavorite(selected)}><Bookmark size={18}/>{t(favorites.includes(partIdentity(selected))?'unsave':'save')}</button></Modal>}
    {ackOffer&&<Modal title={t('addUnknownTitle')} close={()=>{if(!cartBusy)setAckOffer(null);}}><p className="modal-description">{ackOffer.name[locale]} · <bdi>{ackOffer.partNumber}</bdi></p><div className="notice">{t(ackOffer.stockStatus)} — {t('unknownStock')}</div>{cartError&&<div className="error-box" role="alert">{t(cartError)}</div>}<label className="checkbox-label availability-check"><input type="checkbox" checked={stockAcknowledged} onChange={e=>setStockAcknowledged(e.target.checked)}/><span>{t('acknowledgeStock')}</span></label><button className="primary-button full" disabled={!stockAcknowledged||cartBusy} onClick={()=>void addOffer(ackOffer,true)}><ShoppingBag size={18}/>{t(cartBusy?'actionBusy':'addToCart')}</button></Modal>}
    {profilesOpen&&<Modal title={t('profileTitle')} close={()=>{if(!profileBusy){setProfilesOpen(false);setPendingOffer(null);}}}><p className="modal-description">{t('profileText')}</p>{pendingOffer&&<div className="notice">{t('pendingCart')} <bdi>{pendingOffer.partNumber}</bdi></div>}{error&&<div className="error-box" role="alert">{t(error)}</div>}<div className="persona-list">{(['buyer','owner','staff','operator'] as Persona[]).map(persona=><button disabled={profileBusy} onClick={()=>void changeAccount(persona)} className={`persona ${data?.user?.role===persona?'current':''}`} key={persona}><span className="persona-icon">{persona==='buyer'?<UserRound/>:persona==='owner'?<Store/>:persona==='staff'?<UsersRound/>:<ShieldCheck/>}</span><span><b>{t(persona)}</b><small>{t(`${persona}Hint`)}</small></span>{data?.user?.role===persona?<CheckCircle2 size={20}/>:<DirectionArrow size={19}/>}</button>)}</div>{profileBusy&&<p role="status">{t('profileBusy')}</p>}{data?.user&&<button className="logout-button" disabled={profileBusy} onClick={()=>void changeAccount(null)}><LogOut size={16}/>{t('logout')}</button>}</Modal>}
  </div>;
}

function StoreWorkspace({ user, locale, chooseOwner, money, date, openRequests }: { user: User|null; locale: Locale; chooseOwner:()=>void; money:(n:string)=>string; date:(d:string)=>string; openRequests:()=>void }) {
  const t=(key:string)=>translate(locale,key);
  const [tab,setTab]=useState<'profile'|'integration'>('profile');
  const [draft,setDraft]=useState<StoreDraft|null>(null);
  const [connector,setConnector]=useState<Connector|null>(null);
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [fieldErrors,setFieldErrors]=useState<FieldError[]>([]);
  const [source,setSource]=useState('');
  const [preview,setPreview]=useState<Preview|null>(null);
  const canView=Boolean(user&&(user.role==='owner'||user.role==='staff'));
  const isOwner=user?.role==='owner';
  useEffect(()=>{
    let active=true;setDraft(null);setConnector(null);setError('');setSuccess('');setPreview(null);setSource('');setFieldErrors([]);
    if(!canView) return;
    setLoading(true);
    const tasks:Promise<unknown>[]=[api<{store:StoreDraft}>('store').then(r=>{if(active)setDraft(r.store);})];
    if(isOwner) tasks.push(api<{connector:Connector}>('connector').then(r=>{if(active){setConnector(r.connector);setSource(JSON.stringify(r.connector.sampleRecords,null,2));}}));
    Promise.all(tasks).catch(e=>{if(active)setError(e instanceof ApiError?e.code:'connectionError');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[user?.id,canView,isOwner]);
  const save=async(e:FormEvent)=>{
    e.preventDefault();if(!draft)return;setBusy('save');setError('');setSuccess('');setFieldErrors([]);
    try{const r=await api<{store:StoreDraft}>('store','PATCH',{name:draft.name,city:draft.city,publicPhone:draft.publicPhone,description:draft.description});setDraft(r.store);setSuccess('savedDraft');}
    catch(e){setError(e instanceof ApiError?e.code:'connectionError');if(e instanceof ApiError)setFieldErrors(e.fields);}finally{setBusy('');}
  };
  const validate=async()=>{
    setBusy('preview');setError('');setSuccess('');setPreview(null);
    try { let records:unknown;try{records=JSON.parse(source);}catch{throw new ApiError('invalidJson');}setPreview(await api<Preview>('connector/preview','POST',{records})); }
    catch(e){setError(e instanceof ApiError?e.code:'connectionError');}finally{setBusy('');}
  };
  const apply=async()=>{
    if(!preview)return;setBusy('apply');setError('');setSuccess('');
    try{const result=await api<{status:string}>('connector/apply','POST',{previewId:preview.previewId});setSuccess(result.status==='already_applied'?'importRepeated':'importSaved');const result2=await api<{connector:Connector}>('connector');setConnector(result2.connector);}
    catch(e){setError(e instanceof ApiError?e.code:'connectionError');}finally{setBusy('');}
  };
  const inputError=(code:string)=>t(code);
  if(!canView)return <section className="store-intro content-width"><div className="store-intro-copy"><span className="eyebrow dark"><Store size={16}/>{t('forStores')}</span><h1>{t('storeIntro').split('\n').map((s,i)=><span key={i}>{s}</span>)}</h1><p>{t('storeIntroText')}</p><button className="primary-button" onClick={chooseOwner}><Store size={18}/>{t('chooseOwner')}</button><span className="intro-demo"><LockKeyhole size={14}/>{t('privateHint')}</span></div><div className="onboarding-steps">{[1,2,3].map((n)=><div key={n}><span className="step-number">0{n}</span><div><h3>{t(['','stepOne','stepTwo','stepThree'][n])}</h3><p>{t(['','stepOneText','stepTwoText','stepThreeText'][n])}</p></div></div>)}</div></section>;
  return <section className="workspace content-width"><div className="section-heading"><div><div className="eyebrow dark">{t(user!.role)}</div><h1>{t('workspace')}</h1><p>{t('workspaceText')}</p></div><span className="private-badge"><LockKeyhole size={14}/>{t('privateDraft')}</span></div><div className="workspace-tabs"><button onClick={openRequests}><FileText size={18}/>{t('incomingRequests')}</button><button className={tab==='profile'?'selected':''} onClick={()=>{setTab('profile');setError('');setSuccess('');}}><Store size={18}/>{t('storeProfile')}</button>{isOwner&&<button className={tab==='integration'?'selected':''} onClick={()=>{setTab('integration');setError('');setSuccess('');}}><Link2 size={18}/>{t('integration')}</button>}</div>{loading&&<div className="loading-state"><span className="spinner"/>{t('loading')}</div>}{error&&<div className="error-box" role="alert">{inputError(error)}</div>}{success&&<div className="success-box" role="status"><CheckCircle2 size={18}/>{t(success)}</div>}
    {tab==='profile'&&draft&&<div className="workspace-grid"><form className="surface store-form" onSubmit={save}><div className="panel-heading"><h2>{t('storeProfile')}</h2><span className="tag">{t('privateDraft')}</span></div>{fieldErrors.length>0&&<ul className="field-errors" role="alert">{fieldErrors.map((issue,i)=><li key={i}><b>{t(issue.field)}</b>: {t(issue.code)}</li>)}</ul>}{!isOwner&&<div className="notice"><LockKeyhole size={17}/>{t('readOnly')}</div>}<fieldset disabled={!isOwner||Boolean(busy)}><label className="field-label">{t('name')}<input required minLength={2} maxLength={120} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})} dir="auto"/></label><div className="form-row"><label className="field-label">{t('city')}<select value={draft.city} onChange={e=>setDraft({...draft,city:e.target.value})}>{['Riyadh','Jeddah','Dammam'].map(c=><option key={c} value={c}>{t(c)}</option>)}</select></label><label className="field-label">{t('publicPhone')}<input type="tel" dir="ltr" placeholder="+966 5X XXX XXXX" value={draft.publicPhone} onChange={e=>setDraft({...draft,publicPhone:e.target.value})}/></label></div><label className="field-label">{t('description')}<textarea rows={5} maxLength={1200} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} dir="auto"/></label>{isOwner&&<button type="submit" className="primary-button">{busy==='save'?<span className="spinner small"/>:<Check size={17}/>} {t(busy==='save'?'saving':'saveDraft')}</button>}</fieldset></form><aside className="draft-preview"><div className="draft-cover"><Mark/></div><div className="draft-preview-inner"><span className="private-badge"><LockKeyhole size={13}/>{t('privateDraft')}</span><h3>{draft.name}</h3><p className="preview-city"><MapPin size={15}/>{t(draft.city)}</p><p className="draft-description">{draft.description}</p>{draft.publicPhone&&<p><bdi>{draft.publicPhone}</bdi></p>}<div className="preview-note"><ShieldCheck size={21}/><p>{t('privateHint')}</p></div></div></aside></div>}
    {tab==='integration'&&isOwner&&connector&&<div className="integration-workspace"><div className="connection-overview"><div className="connection-icon"><Database size={26}/></div><div><span className="eyebrow dark">{t('testSource')}</span><h2>{t('notConnected')}</h2><p>{t('testOnly')}</p></div><span className="private-badge"><LockKeyhole size={14}/>{t('privateImport')}</span></div><div className="import-layout"><div className="surface import-editor"><div className="panel-heading"><h3>{t('sampleData')}</h3><button className="text-button" onClick={()=>{setSource(JSON.stringify(connector.sampleRecords,null,2));setPreview(null);setSuccess('');}}>{t('restoreSample')}</button></div><p className="muted">{t('inputHelp')}</p><label className="sr-only" htmlFor="import-records">{t('sampleData')}</label><textarea id="import-records" className="code-editor" spellCheck={false} dir="ltr" value={source} onChange={e=>{setSource(e.target.value);setPreview(null);setSuccess('');}}/><button className="primary-button" disabled={Boolean(busy)} onClick={()=>void validate()}>{busy==='preview'?<span className="spinner small"/>:<FileCheck2 size={18}/>} {t(busy==='preview'?'validating':'previewImport')}</button></div><div className="import-inspection"><div className="surface"><div className="panel-heading"><h3>{t('connection')}</h3><Link2 size={18}/></div><p className="muted">{t('integrationText')}</p><dl className="connection-facts"><div><dt>{t('status')}</dt><dd><span className="status-dot"/>{t('testSource')}</dd></div><div><dt>{t('lastImport')}</dt><dd>{connector.lastImportAt?date(connector.lastImportAt):t('never')}</dd></div><div><dt>{t('privateOffers')}</dt><dd>{connector.privateOfferCount}</dd></div></dl></div>{preview&&<div className={`surface preview-result ${preview.valid?'valid':'invalid'}`}><div className="preview-result-title">{preview.valid?<CheckCircle2 size={23}/>:<CircleHelp size={23}/>}<h3>{t(preview.valid?'previewValid':'previewInvalid')}</h3></div><div className="import-counts"><div><b>{preview.accepted}</b><span>{t('validRows')}</span></div><div><b>{preview.rejected}</b><span>{t('invalidRows')}</span></div></div>{preview.errors.length>0&&<ul className="import-errors">{preview.errors.map((item,i)=><li key={i}><b>{t('row')} {item.row} · <bdi>{item.field}</bdi></b><span>{inputError(item.code)}</span></li>)}</ul>}{preview.valid&&<button className="primary-button full" disabled={Boolean(busy)} onClick={()=>void apply()}>{busy==='apply'?<span className="spinner small"/>:<LockKeyhole size={17}/>} {t(busy==='apply'?'applying':'applyImport')}</button>}</div>}</div></div><div className="surface private-imports"><div className="panel-heading"><h3>{t('privateOffers')}</h3><span className="tag">{connector.privateOfferCount}</span></div><p className="muted">{t('privateOffersHint')}</p>{!connector.privateOffers.length?<p className="no-private">{t('noPrivateOffers')}</p>:<div className="private-offer-list">{connector.privateOffers.map(o=><div key={o.id}><Package size={22}/><div><b>{o.name[locale]||o.name.en}</b><small><bdi>{o.partNumber}</bdi> · {o.brand}</small></div><span className="private-offer-stock">{t(o.stockStatus)} · {o.quantity??'—'}</span><strong><bdi>{money(o.price)}</bdi> {t('currency')}</strong></div>)}</div>}</div></div>}
  </section>;
}
