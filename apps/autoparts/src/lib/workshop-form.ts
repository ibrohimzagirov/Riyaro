import {normalizeSearch} from './i18n';
/** Early form feedback only; the server remains the authority for access and relationships. */
export function workshopFormErrors(kind:string,values:Record<string,unknown>,editing=false){
 const errors:Record<string,'required'|'invalid'>={};
 const required:Record<string,string[]>={customer:['name'],vehicle:['customerId','description'],visit:['vehicleId','reason','date'],service:['vehicleId','date','work'],need:['vehicleId','description','quantity']};
 for(const field of [...(required[kind]??[]),...(editing?['correction']:[])])if(!String(values[field]??'').trim())errors[field]='required';
 for(const field of ['date','dueDate']){const value=String(values[field]??'');if(value&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))errors[field]='invalid';}
 for(const [field,min,max] of [['year',1900,2100],['mileage',0,9999999],['quantity',1,999]] as const){const raw=values[field];if(raw!==undefined&&raw!==null&&raw!==''){const n=Number(normalizeSearch(String(raw)));if(!Number.isSafeInteger(n)||n<min||n>max)errors[field]='invalid';}}
 if(values.vin&&!/^[A-HJ-NPR-Z0-9]{17}$/i.test(String(values.vin).trim()))errors.vin='invalid';
 return errors;
}
