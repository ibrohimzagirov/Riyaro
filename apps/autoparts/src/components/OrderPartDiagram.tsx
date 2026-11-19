'use client';
import {useEffect,useRef,useState} from 'react';
import {Expand,X,ImageOff} from 'lucide-react';
import Drawing from './ColoredPartIllustration';
import type {Locale} from '@/lib/i18n';
import type {CartItem} from './TradingWorkspace';

const copy={ru:{demo:'Учебная схема',open:'Увеличить схему',close:'Закрыть',missing:'Схема пока не подключена',note:'Условная иллюстрация детали. Не заводская схема и не подтверждение совместимости по VIN.'},en:{demo:'Illustrative diagram',open:'Enlarge diagram',close:'Close',missing:'Diagram not connected yet',note:'Illustrative example only. Not a factory diagram or confirmation of VIN compatibility.'},ar:{demo:'رسم توضيحي تجريبي',open:'تكبير الرسم',close:'إغلاق',missing:'المخطط غير متصل بعد',note:'رسم توضيحي فقط، وليس مخطط المصنع أو تأكيد التوافق مع رقم الهيكل.'}};
// Only our explicitly synthetic parts get illustrative drawings. Never infer a factory diagram for real stock.
export function demoDiagramKind(item:Pick<CartItem,'brand'|'partNumber'>){
 if(item.brand!=='NurTech Demo')return null;
 const part=item.partNumber;
 if(/^DEMO-(AIR|CABIN)-001$/.test(part))return 'filter';
 if(part==='DEMO-OIL-001')return 'oilFilter';
 if(/^DEMO-(PADS|REARPADS)-001$/.test(part))return 'brakes';
 if(part==='DEMO-BATTERY-001')return 'battery';
 if(/^DEMO-(OIL5W30|BRAKEFLUID)-001$/.test(part))return 'fluid';
 if(part==='DEMO-SPARK-001')return 'spark';
 if(part==='DEMO-PUMP-001')return 'waterPump';
 if(part==='DEMO-SHOCK-001')return 'suspension';
 return null;
}
type Kind=NonNullable<ReturnType<typeof demoDiagramKind>>;
function Enlarged({kind,name,locale,onClose}:{kind:Kind;name:string;locale:Locale;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),c=copy[locale];
 useEffect(()=>{const d=ref.current,trigger=document.activeElement;d?.showModal();return()=>{d?.close();if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});};},[]);
 return <dialog ref={ref} className="modal order-diagram-modal" aria-label={name} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-inner"><div className="modal-head"><h2>{name}</h2><button className="icon-button" aria-label={c.close} onClick={onClose}><X size={20}/></button></div><Drawing kind={kind}/><p>{c.note}</p></div></dialog>;
}
export default function OrderPartDiagram({items,locale}:{items:CartItem[];locale:Locale}){
 const [selected,setSelected]=useState<number|null>(null),c=copy[locale],item=selected===null?null:items[selected],kind=item&&demoDiagramKind(item);
 return <div className="order-header-diagrams">{items.map((item,index)=>{const diagram=demoDiagramKind(item),name=item.name[locale]||item.name.en;return diagram?<button key={item.lineId||item.offerId} className="order-diagram-preview" onClick={()=>setSelected(index)} aria-label={`${c.open}: ${name}`}><Drawing kind={diagram}/><span>{c.demo}<Expand size={12}/></span></button>:<span key={item.lineId||item.offerId} className="order-diagram-missing" title={name}><ImageOff size={24}/>{c.missing}</span>;})}{item&&kind&&<Enlarged kind={kind} name={item.name[locale]||item.name.en} locale={locale} onClose={()=>setSelected(null)}/>}</div>;
}
