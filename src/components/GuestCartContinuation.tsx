'use client';
import {useEffect,useRef,useState} from 'react';
import type {Locale} from '@/lib/i18n';
import {translate} from '@/lib/i18n';
import type {ComparisonIdentity} from '@/lib/catalog-comparison';
import type {Cart} from './TradingWorkspace';
import {formatMoney} from '@/lib/format';
import type {PublicBranch} from '@/lib/public-branch';
import type {PurchaseTerms} from '@/lib/price-order';
import BranchLabel from './BranchLabel';
import {ApiError} from './client-api';

export type GuestOffer={branch?:PublicBranch|null;id:string;partNumber:string;brand:string;name:Record<string,string>;category:string;price:string|null;salePackQuantity?:number;minimumSalePacks?:number;partKind?:'original'|'analog'|'unspecified';purchaseTerms?:PurchaseTerms;currency:string;vatIncluded:boolean;stockStatus:string;quantity:number|null;comparisonIdentity?:ComparisonIdentity|null;storeName:Record<string,string>};
export type GuestIntent={id:string;offer:GuestOffer;city:string;query:string;createdAt:number;accountId?:string};
type Captured={accountId:string;intentId:string;offer:GuestOffer;version:number;ack:boolean;createdAt:number};
type Scope={accountId:string;intentId:string;generation:number};
const copy={
 ru:{title:'Выбранная до входа деталь',checking:'Проверяем цену и наличие перед добавлением…',general:'Добавим выбранное количество без привязки к машине, как в гостевом поиске.',requested:'Запрошено штук',buying:'К покупке штук',total:'Сумма за выбранное количество',onRequest:'Цена по запросу',changed:'Условия изменились. Проверьте новое предложение перед добавлением.',before:'Вы выбрали',now:'Сейчас',accept:'Принять условия и добавить',retry:'Повторить проверку',cancel:'Отменить добавление',personal:'Перейти в личный кабинет для покупки',missing:'Предложение больше недоступно. Вернитесь к поиску.',failed:'Не удалось подтвердить результат. Повторим то же действие без добавления второй единицы.',ack:'Наличие нужно подтвердить у магазина.',work:'Выбор сохранён. Для личной покупки откройте личный кабинет.',cartUpdated:'Корзина изменилась. Проверьте предложение и повторите добавление.',cartChanged:'Условия уже сохранённой позиции изменились. Сначала проверьте их в корзине.',alreadyHandled:'Этот выбор уже обрабатывался. Проверьте результат в корзине.',openCart:'Открыть корзину для проверки',vat:'НДС',included:'Включён',excluded:'Включение не указано',condition:'Состояние',unit:'Единица продажи',pack:'Количество в упаковке',variant:'Вариант',unknown:'Не указано',new:'Новая',used:'Бывшая в употреблении',remanufactured:'Восстановленная',piece:'Штука',set:'Комплект',stock:'Доступное количество',synthetic:'Учебный стандартный вариант'},
 en:{title:'Part selected before signing in',checking:'Checking price and availability before adding…',general:'Add the selected quantity without a vehicle, as selected in guest search.',requested:'Pieces requested',buying:'Pieces to purchase',total:'Total for selected quantity',onRequest:'Price on request',changed:'The offer changed. Review the current terms before adding.',before:'Your selection',now:'Current offer',accept:'Accept terms and add',retry:'Retry the check',cancel:'Cancel adding',personal:'Switch to personal workspace to buy',missing:'This offer is no longer available. Return to search.',failed:'The result could not be confirmed. Retry the same action without adding a second unit.',ack:'Availability needs store confirmation.',work:'Your selection is saved. Open your personal workspace to buy.',cartUpdated:'Your cart changed. Check the offer and retry adding.',cartChanged:'Terms of the item already in your cart changed. Review them in the cart first.',alreadyHandled:'This selection was already processed. Check the result in your cart.',openCart:'Open cart to review',vat:'VAT',included:'Included',excluded:'Inclusion not specified',condition:'Condition',unit:'Sale unit',pack:'Pack quantity',variant:'Variant',unknown:'Not specified',new:'New',used:'Used',remanufactured:'Remanufactured',piece:'Piece',set:'Set',stock:'Available quantity',synthetic:'Standard demo variant'},
 ar:{title:'القطعة المختارة قبل الدخول',checking:'نتحقق من السعر والتوفر قبل الإضافة…',general:'ستُضاف الكمية المختارة دون ربط بسيارة، كما اخترتها قبل الدخول.',requested:'العدد المطلوب',buying:'العدد للشراء',total:'إجمالي الكمية المختارة',onRequest:'السعر عند الطلب',changed:'تغير العرض. راجع الشروط الحالية قبل الإضافة.',before:'اختيارك',now:'العرض الحالي',accept:'قبول الشروط والإضافة',retry:'إعادة التحقق',cancel:'إلغاء الإضافة',personal:'فتح المساحة الشخصية للشراء',missing:'لم يعد هذا العرض متاحًا. ارجع إلى البحث.',failed:'تعذر تأكيد النتيجة. أعد المحاولة بنفس الطلب دون إضافة وحدة ثانية.',ack:'يجب تأكيد التوفر مع المتجر.',work:'حُفظ اختيارك. افتح مساحتك الشخصية للشراء.',cartUpdated:'تغيرت السلة. راجع العرض ثم أعد محاولة الإضافة.',cartChanged:'تغيرت شروط القطعة المحفوظة في السلة. راجعها في السلة أولًا.',alreadyHandled:'تمت معالجة هذا الاختيار سابقًا. تحقق من النتيجة في السلة.',openCart:'فتح السلة للمراجعة',vat:'ضريبة القيمة المضافة',included:'مشمولة',excluded:'لم يُحدد شمولها',condition:'الحالة',unit:'وحدة البيع',pack:'العدد في العبوة',variant:'النسخة',unknown:'غير محدد',new:'جديدة',used:'مستعملة',remanufactured:'مجددة',piece:'قطعة',set:'طقم',stock:'الكمية المتاحة',synthetic:'نسخة تجريبية قياسية'}
};
function terms(o:GuestOffer){const i=o.comparisonIdentity;return{branch:o.branch??null,id:o.id,partNumber:o.partNumber,brand:o.brand,category:o.category,comparisonIdentity:i?{condition:i.condition,saleUnit:i.saleUnit,packQuantity:i.packQuantity,variant:i.variant}:null,salePackQuantity:o.salePackQuantity??1,minimumSalePacks:o.minimumSalePacks??1,partKind:o.partKind??'unspecified',price:o.price,currency:o.currency,vatIncluded:o.vatIncluded,stockStatus:o.stockStatus,quantity:o.quantity};}
function offerSnapshot(o:GuestOffer):GuestOffer{return{...terms(o),name:o.name,storeName:o.storeName,...(o.purchaseTerms?{purchaseTerms:{...o.purchaseTerms}}:{})};}
function storageKey(accountId:string,intentId:string){return 'nurtech.cartAttempt.'+encodeURIComponent(accountId)+'.'+encodeURIComponent(intentId);}
function readAttempt(accountId:string,intent:GuestIntent):Captured|null{
 try{
  const value=JSON.parse(sessionStorage.getItem(storageKey(accountId,intent.id))??'null') as Captured|null;
  if(!value||value.accountId!==accountId||value.intentId!==intent.id||value.offer?.id!==intent.offer.id||!Number.isSafeInteger(value.version)||value.version<1||typeof value.ack!=='boolean'||!Number.isFinite(value.createdAt)||Date.now()-value.createdAt<0||Date.now()-value.createdAt>=3600000)return null;
  const offer=value.offer;
  if(['id','partNumber','brand','category','price','currency','stockStatus'].some(key=>typeof offer[key as keyof GuestOffer]!=='string')||!offer.name||!offer.storeName||typeof offer.vatIncluded!=='boolean'||!(offer.quantity===null||Number.isInteger(offer.quantity)))return null;
  if(offer.purchaseTerms&&(!Number.isSafeInteger(offer.purchaseTerms.salePacks)||offer.purchaseTerms.salePacks<1||offer.purchaseTerms.salePacks>999||!Number.isSafeInteger(offer.purchaseTerms.requestedQuantity)||offer.purchaseTerms.requestedQuantity<1||offer.purchaseTerms.requestedQuantity>999||offer.purchaseTerms.requestedQuantity!==(intent.offer.purchaseTerms?.requestedQuantity??1)))return null;
  return {...value,offer:offerSnapshot(offer)};
 }catch{return null;}
}

export default function GuestCartContinuation({intent,accountId,personal,locale,onPersonal,onCancel,onDone}:{intent:GuestIntent;accountId:string;personal:boolean;locale:Locale;onPersonal:()=>void;onCancel:()=>void;onDone:(cart:Cart,added:boolean)=>void}){
 const c=copy[locale];
 const[current,setCurrent]=useState<GuestOffer|null>(null),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ack,setAck]=useState(false),[missing,setMissing]=useState(false),[cartReview,setCartReview]=useState(false),[hasAttempt,setHasAttempt]=useState(false);
 const latest=useRef({accountId,intentId:intent.id,personal});latest.current={accountId,intentId:intent.id,personal};
 const generation=useRef(0),mounted=useRef(false),checkSequence=useRef(0),automatic=useRef(false),running=useRef<symbol|null>(null),captured=useRef<Captured|null>(null),controllers=useRef(new Set<AbortController>());
 const changed=Boolean(current&&JSON.stringify(terms(current))!==JSON.stringify(terms(intent.offer)));
 const scope=():Scope=>({accountId,intentId:intent.id,generation:generation.current});
 const live=(s:Scope)=>mounted.current&&s.generation===generation.current&&latest.current.personal&&latest.current.accountId===s.accountId&&latest.current.intentId===s.intentId;
 const discardAttempt=(s:Scope)=>{if(!live(s))return;captured.current=null;setHasAttempt(false);try{sessionStorage.removeItem(storageKey(s.accountId,s.intentId));}catch{}};
 // Every request stays bound to this account and personal workspace, even if the app's
 // shared API headers change before React renders an account/workspace switch.
 const request=async<T,>(s:Scope,controller:AbortController,path:string,method='GET',body?:unknown):Promise<T>=>{
  if(!live(s)||controller.signal.aborted)throw new DOMException('Scope ended','AbortError');
  let response:Response;
  try{response=await fetch('/api/'+path,{method,headers:{'x-nurtech-account':s.accountId,'x-nurtech-workspace':'personal',...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:controller.signal});}
  catch(e){if(controller.signal.aborted)throw e;throw new ApiError('connectionError');}
  if(!live(s))throw new DOMException('Scope ended','AbortError');
  let data;
  try{data=await response.json();}catch{throw new ApiError('server_error');}
  if(!live(s))throw new DOMException('Scope ended','AbortError');
  if(!response.ok)throw new ApiError(data.error?.code??'server_error',[],data.error?.details,response.status);
  return data as T;
 };
 const check=async()=>{
  const s=scope();if(!live(s))return;const seq=++checkSequence.current,controller=new AbortController();controllers.current.add(controller);
  setLoading(true);setError('');setMissing(false);setCartReview(false);
  try{
   // The original article or city may change; identify the live offer by its exact ID.
   const data=await request<{offers:GuestOffer[];taxUnspecifiedOffers:GuestOffer[]}>(s,controller,'fitment/search','POST',{vehicleId:null,city:null,query:'',offerId:intent.offer.id,requestedQuantity:intent.offer.purchaseTerms?.requestedQuantity??1});
   if(!live(s)||seq!==checkSequence.current)return;
   const found=[...data.offers,...(data.taxUnspecifiedOffers??[])].find(o=>o.id===intent.offer.id)??null;setCurrent(found);setAck(false);setMissing(!found||found.price===null||found.stockStatus==='out_of_stock'||found.quantity===0);
  }catch{if(live(s)&&seq===checkSequence.current)setError(c.failed);}
  finally{controllers.current.delete(controller);if(live(s)&&seq===checkSequence.current)setLoading(false);}
 };
 const add=async(saved:Captured|null=null)=>{
  const s=scope();if(!live(s)||running.current||(!saved&&(!current||missing)))return;
  const run=Symbol('cart add'),controller=new AbortController();running.current=run;controllers.current.add(controller);setBusy(true);setError('');
  try{
   let attempt=saved??captured.current;
   if(!attempt){
    if(!current)return;
    const result=await request<{cart:Cart}>(s,controller,'cart');if(!live(s))return;
    if(result.cart.id!==s.accountId)throw new ApiError('ACCOUNT_CONTEXT_CHANGED');
    attempt={accountId:s.accountId,intentId:s.intentId,offer:offerSnapshot(current),version:result.cart.version,ack,createdAt:Date.now()};
    captured.current=attempt;setHasAttempt(true);
    // Persist the exact approved terms and acknowledgement before sending. A reload
    // after a lost response must replay this action, not capture a different offer.
    try{sessionStorage.setItem(storageKey(s.accountId,s.intentId),JSON.stringify(attempt));}catch{}
   }
   if(!live(s)||attempt.accountId!==s.accountId||attempt.intentId!==s.intentId)return;
   const next=await request<{cart:Cart;replayed?:boolean}>(s,controller,'cart/items','POST',{offerId:attempt.offer.id,quantity:attempt.offer.purchaseTerms?.salePacks??1,vehicleId:null,expectedVersion:attempt.version,idempotencyKey:attempt.intentId,reviewedOffer:terms(attempt.offer),...(['unknown','preorder'].includes(attempt.offer.stockStatus)?{availabilityAcknowledged:attempt.ack}:{})});
   if(!live(s)||next.cart.id!==s.accountId)return;
   discardAttempt(s);onDone(next.cart,next.replayed!==true);
  }catch(e){
   if(!live(s))return;
   if(e instanceof ApiError&&['OFFER_CHANGED','VERSION_CONFLICT','OFFER_UNAVAILABLE','AVAILABILITY_ACK_REQUIRED'].includes(e.code)){
    discardAttempt(s);await check();if(live(s))setError(e.code==='VERSION_CONFLICT'?c.cartUpdated:c.changed);
   }else if(e instanceof ApiError&&['CART_OFFERS_CHANGED','IDEMPOTENCY_CONFLICT'].includes(e.code)){
    discardAttempt(s);setCartReview(true);setError(e.code==='CART_OFFERS_CHANGED'?c.cartChanged:c.alreadyHandled);
   }else{
    if(e instanceof ApiError&&e.status&&e.status>=400&&e.status<500)discardAttempt(s);
    setError(c.failed);
   }
  }finally{controllers.current.delete(controller);if(running.current===run)running.current=null;if(live(s))setBusy(false);}
 };
 const openCart=async()=>{
  const s=scope();if(!live(s)||running.current)return;const run=Symbol('cart review'),controller=new AbortController();running.current=run;controllers.current.add(controller);setBusy(true);
  try{const result=await request<{cart:Cart}>(s,controller,'cart');if(live(s)&&result.cart.id===s.accountId){discardAttempt(s);onDone(result.cart,false);}}
  catch{if(live(s))setError(c.failed);}
  finally{controllers.current.delete(controller);if(running.current===run)running.current=null;if(live(s))setBusy(false);}
 };
 useEffect(()=>{
  mounted.current=true;++generation.current;running.current=null;automatic.current=false;setCurrent(null);setError('');setMissing(false);setCartReview(false);setBusy(false);setLoading(false);setAck(false);
  captured.current=readAttempt(accountId,intent);setHasAttempt(Boolean(captured.current));
  if(personal){if(captured.current){automatic.current=true;setCurrent(captured.current.offer);setAck(captured.current.ack);void add(captured.current);}else void check();}
  return()=>{mounted.current=false;++generation.current;++checkSequence.current;controllers.current.forEach(controller=>controller.abort());controllers.current.clear();};
 },[intent.id,accountId,personal]);
 useEffect(()=>{if(personal&&current&&!changed&&!loading&&!busy&&!missing&&!error&&!cartReview&&!automatic.current&&current.stockStatus==='in_stock'){automatic.current=true;void add();}},[personal,current,changed,loading,busy,missing,error,cartReview]);
 const offerFacts=(offer:GuestOffer,label:string,historical=false)=>{const identity=offer.comparisonIdentity,terms=offer.purchaseTerms;return <div><small>{label}</small><strong><bdi>{offer.brand} · {offer.partNumber} · {offer.price===null?c.onRequest:formatMoney(terms?.totalPrice??offer.price,locale)} {offer.price===null?'':offer.currency}</bdi></strong><span>{translate(locale,offer.stockStatus)}</span><BranchLabel branch={offer.branch} locale={locale} historical={historical}/><dl><dt>{c.requested}</dt><dd>{terms?.requestedQuantity??1}</dd><dt>{c.buying}</dt><dd>{terms?.purchaseQuantity??offer.salePackQuantity??1}</dd><dt>{c.stock}</dt><dd>{offer.quantity??c.unknown}</dd><dt>{c.vat}</dt><dd>{offer.vatIncluded?c.included:c.excluded}</dd><dt>{c.condition}</dt><dd>{identity?c[identity.condition]:c.unknown}</dd><dt>{c.unit}</dt><dd>{identity?c[identity.saleUnit]:c.unknown}</dd><dt>{c.pack}</dt><dd>{offer.salePackQuantity??identity?.packQuantity??c.unknown}</dd><dt>{c.variant}</dt><dd><bdi>{identity?.variant==='synthetic-standard'?c.synthetic:identity?.variant||c.unknown}</bdi></dd></dl></div>;};
 return <section className="content-width guest-continuation" aria-label={c.title}>
  <h2>{c.title}</h2><p><bdi>{intent.offer.brand} · {intent.offer.partNumber}</bdi> · {intent.offer.storeName[locale]??intent.offer.storeName.en}</p>{(!current||!changed)&&<BranchLabel branch={(current??intent.offer).branch} locale={locale} historical={!current}/>}<p>{c.general}</p><p>{c.requested}: <bdi>{intent.offer.purchaseTerms?.requestedQuantity??1}</bdi> · {c.buying}: <bdi>{(current??intent.offer).purchaseTerms?.purchaseQuantity??(current??intent.offer).salePackQuantity??1}</bdi> · {c.total}: <bdi>{(current??intent.offer).price===null?c.onRequest:formatMoney((current??intent.offer).purchaseTerms?.totalPrice??(current??intent.offer).price!,locale)}</bdi></p>
  {!personal?<><p>{c.work}</p><button className="primary-button" onClick={onPersonal}>{c.personal}</button></>:<>
   {(loading||busy)&&<p role="status">{c.checking}</p>}{missing&&<p role="alert">{c.missing}</p>}{(changed||error)&&<p role="alert">{error||c.changed}</p>}
   {current&&changed&&<div className="guest-offer-diff">{offerFacts(intent.offer,c.before,true)}{offerFacts(current,c.now)}</div>}
   {current&&['unknown','preorder'].includes(current.stockStatus)&&!hasAttempt&&!cartReview&&<label className="checkbox-label"><input type="checkbox" checked={ack} disabled={busy||loading} onChange={e=>setAck(e.target.checked)}/>{c.ack}</label>}
   {cartReview?<button className="primary-button" disabled={busy||loading} onClick={()=>void openCart()}>{c.openCart}</button>:(hasAttempt||current&&!missing)&&(changed||error||hasAttempt||current?.stockStatus!=='in_stock')&&<button className="primary-button" disabled={busy||loading||(!hasAttempt&&Boolean(current&&['unknown','preorder'].includes(current.stockStatus)&&!ack))} onClick={()=>void add(captured.current)}>{changed&&!hasAttempt?c.accept:c.retry}</button>}
   {error&&!current&&!hasAttempt&&!cartReview&&<button className="secondary-button" disabled={busy||loading} onClick={()=>void check()}>{c.retry}</button>}
  </>}
  <button className="text-button" disabled={busy} onClick={()=>{try{sessionStorage.removeItem(storageKey(accountId,intent.id));}catch{}onCancel();}}>{c.cancel}</button>
 </section>;
}
