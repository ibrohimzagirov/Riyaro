'use client';
import {purchaseCopy} from '@/lib/purchase-policy';
import {useState} from 'react';
import {Car,Copy,Check} from 'lucide-react';
import type {VehicleSnapshot,FitmentResult} from '@/lib/vehicle-types';
import type {Locale} from '@/lib/i18n';
import {commerceCopy} from '@/lib/commerce-copy';
import {vehicleCopy} from '@/lib/vehicle-copy';

const copy={
 ru:{title:'Автомобиль в этой заявке',vin:'VIN',version:'Версия автомобиля',legacy:'Создано до подбора по VIN. Автомобиль не указан.',saved:'Сохранённые данные на момент выбора. Изменения в гараже не меняют заявку.',share:'При отправке этот магазин получит VIN и данные автомобиля ниже для этой заявки.',ack:'Я проверил VIN и подтверждаю, что все доступные позиции подходят этому автомобилю на указанных условиях.',quote:'Магазин подтвердил применимость для этой версии условий',stale:'Автомобиль изменён или удалён. Удалите соответствующую строку корзины и выберите деталь заново для актуальной машины.',required:'Для этой позиции нужно выбрать автомобиль. Удалите старую строку и добавьте деталь из подбора по VIN.',fitment:'Сначала нужна подтверждённая совместимость этой детали с автомобилем. Вернитесь в подбор и запросите проверку магазина.',incompatible:'Эта деталь не подходит выбранному автомобилю.',copyFailed:'Не удалось скопировать. Выделите и скопируйте VIN вручную.'},
 en:{title:'Vehicle saved with this request',vin:'VIN',version:'Vehicle version',legacy:'Created before VIN selection. No vehicle was recorded.',saved:'Details saved when selected. Garage changes do not alter this request.',share:'Sending shares the VIN and vehicle details below with this store for this request.',ack:'I checked the VIN and confirm all available lines fit this vehicle under these terms.',quote:'The store confirmed fitment for these terms',stale:'This vehicle was changed or removed. Remove its cart line and select the part again for the current vehicle.',required:'Choose a vehicle for this item. Remove the old line and add the part from VIN selection.',fitment:'This part needs confirmed vehicle fitment first. Return to vehicle search and ask the store to check.',incompatible:'This part does not fit the selected vehicle.',copyFailed:'Could not copy. Select and copy the VIN manually.'},
 ar:{title:'السيارة المحفوظة مع هذا الطلب',vin:'رقم الهيكل',version:'نسخة السيارة',legacy:'أُنشئ قبل اختيار السيارة برقم الهيكل. لم تُسجل سيارة.',saved:'بيانات محفوظة عند الاختيار. تعديل المرآب لا يغيّر هذا الطلب.',share:'عند الإرسال، يحصل هذا المتجر على رقم الهيكل وبيانات السيارة أدناه لهذا الطلب.',ack:'تحققت من رقم الهيكل وأؤكد أن جميع القطع المتاحة تناسب هذه السيارة وفق هذه الشروط.',quote:'أكد المتجر التوافق لهذه النسخة من الشروط',stale:'تم تعديل السيارة أو حذفها. احذف السطر من السلة واختر القطعة مجددًا للسيارة الحالية.',required:'اختر سيارة لهذه القطعة. احذف السطر القديم وأضف القطعة من البحث برقم الهيكل.',fitment:'يلزم تأكيد توافق هذه القطعة مع السيارة أولًا. عُد إلى البحث واطلب من المتجر التحقق.',incompatible:'هذه القطعة لا تناسب السيارة المختارة.',copyFailed:'تعذر النسخ. حدد رقم الهيكل وانسخه يدويًا.'}
};
export function tradeVehicleText(locale:Locale,key:keyof typeof copy.en){return copy[locale][key];}
export function tradeVehicleError(locale:Locale,code:string):string|null{if(code==='ORDER_VIN_REQUIRED')return purchaseCopy(locale).vin;
 if(['VEHICLE_NOT_FOUND','VEHICLE_VERSION_CONFLICT','VEHICLE_VERSION_CHANGED'].includes(code))return copy[locale].stale;
 if(code==='VEHICLE_REQUIRED')return copy[locale].required;
 if(code==='FITMENT_CONFIRMATION_REQUIRED')return copy[locale].fitment;
 if(code==='FITMENT_INCOMPATIBLE')return copy[locale].incompatible;
 if(code==='QUOTE_FITMENT_ACK_REQUIRED')return copy[locale].ack;
 return null;
}
export function VehicleLineLabel({vehicle,locale,contextMode}:{vehicle?:VehicleSnapshot|null;locale:Locale;contextMode?:'general'|'vehicle'}){
 return <p className="vehicle-line-label"><Car size={16}/>{vehicle?<><span>{vehicle.nickname}</span><bdi dir="ltr">…{vehicle.vinLast4}</bdi></>:contextMode==='general'?commerceCopy(locale,'generalShort'):copy[locale].legacy}</p>;
}
export function FitmentNote({fitment,locale}:{fitment?:FitmentResult;locale:Locale}){
 if(!fitment)return null;
 if(fitment.status==='not_checked')return <p className="fitment-quote-note">{commerceCopy(locale,'general')}</p>;
 return <p className="fitment-quote-note">{vehicleCopy(locale,fitment.status)} · {fitment.status==='seller_confirmed'?vehicleCopy(locale,'evidenceSeller'):vehicleCopy(locale,'evidenceDemo')}</p>;
}
export default function VehicleSnapshotCard({vehicle,locale,share=false,contextMode}:{vehicle?:VehicleSnapshot|null;locale:Locale;share?:boolean;contextMode?:'general'|'vehicle'}){
 const [copied,setCopied]=useState(false),[error,setError]=useState(false);
 if(!vehicle)return <p className="notice compact">{contextMode==='general'?commerceCopy(locale,'general'):copy[locale].legacy}</p>;
 return <section className="surface trade-vehicle-card"><h3><Car size={20}/>{vehicle.nickname}</h3>{share&&<p className="vin-share-note">{copy[locale].share}</p>}
 <dl><div><dt>{copy[locale].vin}</dt><dd><bdi dir="ltr">{vehicle.vin}</bdi><button className="icon-button" aria-label={vehicleCopy(locale,'copyVin')} onClick={async()=>{try{await navigator.clipboard.writeText(vehicle.vin);setCopied(true);setError(false);}catch{setError(true);}}}>{copied?<Check size={17}/>:<Copy size={17}/>}</button></dd></div>
 <div><dt>{copy[locale].version}</dt><dd>{vehicle.version}</dd></div>
 {Object.entries(vehicle.details).filter(([,value])=>value!==undefined&&value!=='').map(([key,value])=><div key={key}><dt>{vehicleCopy(locale,key as 'make'|'model'|'year'|'engine'|'body'|'transmission'|'trim')}</dt><dd dir="auto">{String(value)}</dd></div>)}</dl>
 <small>{copy[locale].saved}</small>{error&&<p role="alert">{copy[locale].copyFailed}</p>}</section>;
}
