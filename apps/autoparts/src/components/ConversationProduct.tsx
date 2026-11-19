'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,Package,RefreshCw} from 'lucide-react';
import {translate,type Locale} from '@/lib/i18n';
import type {ConversationProduct as Product} from '@/lib/product-message-types';
import {formatDate,formatMoney,formatNumber} from '@/lib/format';
import {productMessageCopy,productMessageError} from '@/lib/product-message-copy';
import {api,ApiError} from './client-api';
import './product-messages.css';
import {productRecordCopy} from '@/lib/product-record-copy';
import ProductStorage from './ProductStorage';
const inventoryLabels={
 ru:{title:'Карточка товара',back:'Вернуться на склад',live:'Актуальные данные склада',missing:'Позиция больше не доступна в выбранном филиале.'},
 en:{title:'Product details',back:'Back to inventory',live:'Current inventory data',missing:'This item is no longer available in the selected branch.'},
 ar:{title:'بطاقة المنتج',back:'العودة إلى المخزون',live:'بيانات المخزون الحالية',missing:'لم تعد هذه القطعة متاحة في الفرع المحدد.'}
};
const labels={
 ru:{title:'Товар из переписки',back:'Вернуться в переписку',live:'Актуальное предложение магазина',missing:'Товар больше не опубликован. Сохранённая карточка и переписка остаются доступны.',pack:'Штук в упаковке',packPrice:'Цена упаковки',branch:'Филиал'},
 en:{title:'Product from this conversation',back:'Back to conversation',live:'Current store offer',missing:'This product is no longer listed. The saved card and conversation remain available.',pack:'Units per pack',packPrice:'Pack price',branch:'Branch'},
 ar:{title:'المنتج في هذه المحادثة',back:'العودة إلى المحادثة',live:'عرض المتجر الحالي',missing:'لم يعد المنتج منشورًا. تبقى البطاقة المحفوظة والمحادثة متاحتين.',pack:'القطع في العبوة',packPrice:'سعر العبوة',branch:'الفرع'}
};
export default function ConversationProduct({id,locale,onClose,productPath,context='conversation'}:{id:string;locale:Locale;onClose:()=>void;productPath?:string;context?:'conversation'|'inventory'}){
 const c={...labels[locale],...(context==='inventory'?inventoryLabels[locale]:{})},t=(key:string)=>translate(locale,key),dialog=useRef<HTMLDialogElement>(null);
 const [data,setData]=useState<{product:Product|null}|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 useEffect(()=>{const element=dialog.current,trigger=document.activeElement;element?.showModal();return()=>{element?.close();if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});};},[]);
 useEffect(()=>{const request=new AbortController();setData(null);setError('');void api<{product:Product|null}>(productPath??('product-conversations/'+encodeURIComponent(id)+'/product'),'GET',undefined,{signal:request.signal}).then(result=>{if(!request.signal.aborted)setData(result);}).catch(e=>{if(!request.signal.aborted)setError(productMessageError(locale,e instanceof ApiError?e.code:'CONNECTION'));});return()=>request.abort();},[id,locale,revision,productPath]);
 const p=data?.product,record=productRecordCopy(locale);
 return <dialog ref={dialog} className="modal conversation-product-modal" aria-label={c.title} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-inner">
  <div className="modal-head"><h2>{c.title}</h2><button className="secondary-button" onClick={onClose}><ArrowLeft size={18} className="flip-rtl"/>{c.back}</button></div>
  {error?<p role="alert">{error}</p>:!data?<p role="status">{t('loading')}</p>:!p?<p role="status">{c.missing}</p>:<>
   <div className="conversation-product-heading"><span className="product-chat-thumbnail">{p.photos[0]?<img src={p.photos[0]} alt="" width={64} height={64}/>:<Package size={28}/>}</span><div><small>{c.live}</small><h3>{p.name[locale]||p.name.en}</h3><bdi>{p.brand} · {p.partNumber}</bdi></div></div>
   <dl className="conversation-product-facts"><div><dt>{t('store')}</dt><dd>{p.storeName[locale]||p.storeName.en}</dd></div><div><dt>{c.branch}</dt><dd>{p.branch.name} · {t(p.branch.city)}</dd></div><div><dt>{p.salePackQuantity>1?c.packPrice:t('unitPrice')}</dt><dd>{p.price===null?productMessageCopy(locale).askPrice:<bdi>{formatMoney(p.price,locale)} {p.currency}</bdi>}<small>{t(p.vatIncluded?'vat':'vatNotSpecified')}</small></dd></div><div><dt>{t('availability')}</dt><dd className={'live-stock '+(p.stockStatus==='in_stock'?'available':p.stockStatus==='out_of_stock'?'empty':'')}>{t(p.stockStatus)}</dd></div><div><dt>{t('stockAmount')}</dt><dd>{p.availableQuantity===null?t('unknownAmount'):formatNumber(p.availableQuantity,locale)}</dd></div><div><dt>{record.pack}</dt><dd>{formatNumber(p.salePackQuantity,locale)}</dd></div><div><dt>{record.category}</dt><dd>{p.category?t(p.category):record.unknown}</dd></div><div><dt>{record.condition}</dt><dd>{p.itemCondition?record[p.itemCondition]:record.unknown}</dd></div><div><dt>{record.unit}</dt><dd>{p.saleUnit?record[p.saleUnit]:record.unknown}</dd></div><div><dt>{t('checked')}</dt><dd>{formatDate(p.checkedAt,locale)}</dd></div></dl>
   {context==='inventory'&&<ProductStorage offerId={p.offerId} locale={locale} revision={revision}/> }
  </>}
  <button className="text-button" disabled={!data&&!error} onClick={()=>setRevision(v=>v+1)}><RefreshCw size={16}/>{t('refresh')}</button>
 </div></dialog>;
}
