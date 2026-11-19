'use client';
import {useEffect,useRef,useState} from 'react';
import {Expand,X,ImageOff} from 'lucide-react';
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
 if(part==='DEMO-SHOCK-001')return 'suspension';
 return null;
}
type Kind=NonNullable<ReturnType<typeof demoDiagramKind>>;
function Drawing({kind}:{kind:Kind}){
 return <svg viewBox="0 0 320 150" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
 <g opacity=".35" strokeDasharray="3 5"><path d="M28 106 287 40"/></g>
 {kind==='filter'?<>
  <path d="m35 100 73-28 66 27-74 30z m-65-29 0 12 65 27 74-28V99M43 104l57 23 65-25"/>
  <g className="diagram-selected"><path d="m100 58 69-25 62 25-70 28z m-61-28v21l61 28 70-28V58"/>{Array.from({length:9},(_,i)=><path key={i} d={`m${108+i*6} ${61+i*2.5} 60-23v18l-60 24z`}/>)}</g>
  <path d="m201 19 37-13 49 20-38 14z m-48-21v9l48 20 38-14v-9M250 6l10-3 21 9-10 4"/>
 </>:kind==='oilFilter'?<>
  <ellipse cx="62" cy="106" rx="30" ry="13"/><path d="M32 106V72c0-18 60-18 60 0v34M32 72c0 18 60 18 60 0"/><ellipse cx="62" cy="72" rx="22" ry="8"/>
  <g className="diagram-selected"><ellipse cx="160" cy="47" rx="26" ry="11"/><path d="M134 47v49c0 15 52 15 52 0V47M134 96c0-15 52-15 52 0"/>{Array.from({length:7},(_,i)=><path key={i} d={`M${139+i*7} 56v41`}/>)}</g>
  <ellipse cx="254" cy="30" rx="29" ry="12"/><ellipse cx="254" cy="30" rx="10" ry="5"/><path d="M225 30v10c0 16 58 16 58 0V30M242 15v-7h24v7"/>
 </>:kind==='brakes'?<>
  <ellipse cx="82" cy="83" rx="44" ry="57" transform="rotate(20 82 83)"/><ellipse cx="82" cy="83" rx="21" ry="29" transform="rotate(20 82 83)"/><ellipse cx="82" cy="83" rx="8" ry="12"/>
  <path d="m65 46 3 6m29-9-3 7m18 43-7-2m-29 28 2-7m-24-20 6-3"/>
  <g className="diagram-selected"><path d="M148 49q25-15 38 6l-13 58q-18 12-34-6zM155 55q15-8 23 4l-10 47q-13 6-21-2zM202 29q25-15 38 6l-13 58q-18 12-34-6zM209 35q15-8 23 4l-10 47q-13 6-21-2z"/></g>
  <path d="m257 30 19-6 14 10-12 66-16 8-14-11 7-22 9 5 6-33-12-4zM288 15l12-4m-11 11 12-4m-17 96 13-4m-14 11 13-4"/>
 </>:kind==='battery'?<>
  <path d="m37 90 51-17 46 20v35l-51 17-46-20zM37 90l46 20 51-17M83 110v35"/>
  <g className="diagram-selected">{[0,1,2].map(i=><g key={i} transform={`translate(${130+i*23} ${49-i*8})`}><path d="m0 0 13-5 0 52-13 5zM4 4v40m5-42v40"/></g>)}</g>
  <path d="m209 30 51-17 46 20-51 17zM209 30v8l46 20 51-17v-8M228 24v-9l8-3v9m43 17V27l8-3v11"/>
 </>:kind==='fluid'?<>
  <path d="m59 50 28-10 14 9v13l18 16v50l-40 14-32-16V76l12-16zM79 89v53M47 76l32 13 40-11M59 50l23 10 19-11"/>
  <g className="diagram-selected"><path d="M162 38s-27 34-27 52a27 27 0 0 0 54 0c0-18-27-52-27-52zM144 89q0 15 14 18"/></g>
  <path d="m235 24 26-9 20 9v15l-27 10-19-10zM235 24l19 10 27-10m-27 10v15M241 9l20-7 14 7"/>
 </>:kind==='spark'?<>
  <path d="m42 111 29-14 23 14-29 16zM42 111v12l23 15 29-15v-12M65 127v11M57 101l6-22 17-8 9 8-9 24"/>
  <g className="diagram-selected"><path d="m130 93 20-8 28 13-20 8zM130 93V52l20-8 28 13v41M130 52l28 13 20-8m-20 8v41M137 48V32l10-5 24 12v15M147 27V15l10-5 8 5v21"/><path d="m132 63 24 12m-24-4 24 12m-24-4 24 12"/></g>
  <path d="m235 53 22-9 24 12v16l-22 9-24-12zM235 53l24 12 22-9m-22 9v16M247 46V26l10-4 11 6v21"/>
 </>:<>
  <path d="m42 117 8-44 20-6 12 14-9 44-20 6zM48 71l4-20 18-4 5 17M53 131l-3 12m22-18-3 13"/>
  <g className="diagram-selected"><path d="m132 104 14-76 25-7 17 16-14 76-25 7z"/>{Array.from({length:7},(_,i)=><path key={i} d={`m${145-i*2} ${34+i*10} 36 8-3 8-35-7`}/>)}</g>
  <path d="m245 45 5-25 20-5 13 13-5 25-20 6zM258 59l-13 69m12-62-11 58M234 130l23-6 8 6-23 6z"/>
 </>}
 </svg>;
}
function Enlarged({kind,name,locale,onClose}:{kind:Kind;name:string;locale:Locale;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null),c=copy[locale];
 useEffect(()=>{const d=ref.current,trigger=document.activeElement;d?.showModal();return()=>{d?.close();if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});};},[]);
 return <dialog ref={ref} className="modal order-diagram-modal" aria-label={name} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="modal-inner"><div className="modal-head"><h2>{name}</h2><button className="icon-button" aria-label={c.close} onClick={onClose}><X size={20}/></button></div><Drawing kind={kind}/><p>{c.note}</p></div></dialog>;
}
export default function OrderPartDiagram({items,locale}:{items:CartItem[];locale:Locale}){
 const [selected,setSelected]=useState<number|null>(null),c=copy[locale],item=selected===null?null:items[selected],kind=item&&demoDiagramKind(item);
 return <div className="order-header-diagrams">{items.map((item,index)=>{const diagram=demoDiagramKind(item),name=item.name[locale]||item.name.en;return diagram?<button key={item.lineId||item.offerId} className="order-diagram-preview" onClick={()=>setSelected(index)} aria-label={`${c.open}: ${name}`}><Drawing kind={diagram}/><span>{c.demo}<Expand size={12}/></span></button>:<span key={item.lineId||item.offerId} className="order-diagram-missing" title={name}><ImageOff size={24}/>{c.missing}</span>;})}{item&&kind&&<Enlarged kind={kind} name={item.name[locale]||item.name.en} locale={locale} onClose={()=>setSelected(null)}/>}</div>;
}
