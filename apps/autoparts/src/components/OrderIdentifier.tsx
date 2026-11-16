"use client";
import {useState} from 'react';
import type {Locale} from '@/lib/i18n';
export default function OrderIdentifier({id,locale}:{id:string;locale:Locale}){
 const [notice,setNotice]=useState('');const c={ru:{title:'Номер для поддержки',copy:'Скопировать полный номер',done:'Номер скопирован',manual:'Выделите и скопируйте номер в поле'},en:{title:'Support reference',copy:'Copy full reference',done:'Reference copied',manual:'Select and copy the reference in the field'},ar:{title:'رقم الدعم',copy:'نسخ الرقم الكامل',done:'تم نسخ الرقم',manual:'حدد الرقم وانسخه من الحقل'}}[locale];
 return <details className="order-identifier"><summary>{c.title}</summary><input readOnly aria-label={c.title} value={id} dir="ltr" onFocus={event=>event.target.select()}/><button className="text-button" onClick={async()=>{try{await navigator.clipboard.writeText(id);setNotice(c.done);}catch{setNotice(c.manual);}}}>{c.copy}</button>{notice&&<p role="status">{notice}</p>}</details>;
}
