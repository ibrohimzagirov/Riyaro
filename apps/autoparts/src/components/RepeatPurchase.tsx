'use client';
import type {Locale} from '@/lib/i18n';
import {purchaseCopy} from '@/lib/purchase-policy';
export type RepeatItem={offerId:string;partNumber:string;quantity:number;branchId?:string;salePackQuantity?:number;name?:Record<Locale,string>};
export default function RepeatPurchase({locale,items,onRepeat}:{locale:Locale;items:RepeatItem[];onRepeat:(item:RepeatItem)=>void}){const c=purchaseCopy(locale);return <section className="surface"><h3>{c.again}</h3><p>{c.current}</p><div className="service-cabinet-actions">{items.map((item,i)=><button className="secondary-button" key={`${item.offerId}.${i}`} disabled={item.quantity<1} onClick={()=>onRepeat(item)}>{c.again}: {item.name?.[locale]||item.partNumber} · {item.quantity}</button>)}</div></section>;}
