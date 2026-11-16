export const appViews=['catalog','saved','store','cart','orders','seller','messages','fitment','register','login','branches','organization','reviews','public-store','workshop','partners'] as const;
export type AppView=typeof appViews[number];
export type NavigationState={view:AppView;orderId:string|null;requestId:string|null;sellerTab:string;query:string;brand:string;category:string;stockOnly:boolean;sort:string;city:string;vehicleId:string|null;publicBranchId?:string|null;publicOfferId?:string|null;detailOfferId?:string|null;requestedQuantity?:number;returnView?:'catalog'|'saved';condition?:string;partKind?:string};
const uuid=(s:string|null)=>s&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s)?s:null;
const vehicleRouteId=(s:string|null)=>uuid(s)||(s&&/^market-demo-vehicle-[a-z0-9-]{1,70}-[0-9]+$/.test(s)?s:null);
const documentId=(s:string|null)=>uuid(s)||(s&&/^market-demo-[0-9]{3}-(?:order|selection)-[1-8]$/.test(s)?s:null);
const safeId=(value:string|null|undefined)=>value&&/^[A-Za-z0-9_-]{1,100}$/.test(value)?value:null;
const conditions=['new','used','remanufactured'];const kinds=['original','analog'];
const tabs=['today','work','inventory','connections','issues','metrics','store'];
const sorts=['relevance','priceLow','priceHigh','newest'];
const categories=['filters','oils','brakes','engine','electrical','suspension'];
export function routeUrl(state:NavigationState,searchId:string|null):string{
 const p=new URLSearchParams({view:state.view});
 if(state.view==='public-store'&&safeId(state.publicBranchId)){p.set('branch',state.publicBranchId!);if(safeId(state.publicOfferId))p.set('offer',state.publicOfferId!);}
 if(state.view==='public-store'&&state.returnView==='saved')p.set('return','saved');
 if(safeId(state.detailOfferId))p.set('detail',state.detailOfferId!);
 if(state.requestedQuantity&&Number.isInteger(state.requestedQuantity)&&state.requestedQuantity>1&&state.requestedQuantity<=999)p.set('quantity',String(state.requestedQuantity));
 if(conditions.includes(state.condition??''))p.set('condition',state.condition!);if(kinds.includes(state.partKind??''))p.set('kind',state.partKind!);
 if(documentId(state.orderId))p.set('order',state.orderId!);if(documentId(state.requestId))p.set('request',state.requestId!);
 if(state.view==='store'&&tabs.includes(state.sellerTab))p.set('tab',state.sellerTab);
 if(uuid(searchId))p.set('search',searchId!);
 if(categories.includes(state.category))p.set('category',state.category);if(state.stockOnly)p.set('stock','1');
 if(sorts.includes(state.sort)&&state.sort!=='relevance')p.set('sort',state.sort);
 if(['Riyadh','Jeddah','Dammam'].includes(state.city))p.set('city',state.city);
 p.set('vehicle',vehicleRouteId(state.vehicleId)??'none');
 return '/?'+p.toString();
}
export function parseRoute(search:string,privateSearch:{query?:unknown;brand?:unknown}|null):NavigationState|null{
 const p=new URLSearchParams(search),view=p.get('view');if(!appViews.includes(view as AppView))return null;
 return {...(p.get('return')==='saved'?{returnView:'saved' as const}:{}),...(view==='public-store'?{publicBranchId:safeId(p.get('branch')),publicOfferId:safeId(p.get('offer'))}:{}),...(safeId(p.get('detail'))?{detailOfferId:safeId(p.get('detail'))}:{}),...(/^[1-9][0-9]{0,2}$/.test(p.get('quantity')??'')?{requestedQuantity:Number(p.get('quantity'))}:{}),...(conditions.includes(p.get('condition')??'')?{condition:p.get('condition')!}:{}),...(kinds.includes(p.get('kind')??'')?{partKind:p.get('kind')!}:{}),view:view as AppView,orderId:documentId(p.get('order')),requestId:documentId(p.get('request')),sellerTab:tabs.includes(p.get('tab')??'')?p.get('tab')!:'inventory',
 query:typeof privateSearch?.query==='string'?privateSearch.query.slice(0,200):'',brand:typeof privateSearch?.brand==='string'?privateSearch.brand.slice(0,100):'',
 category:categories.includes(p.get('category')??'')?p.get('category')!:'',stockOnly:p.get('stock')==='1',sort:sorts.includes(p.get('sort')??'')?p.get('sort')!:'relevance',city:['Riyadh','Jeddah','Dammam'].includes(p.get('city')??'')?p.get('city')!:'',vehicleId:vehicleRouteId(p.get('vehicle'))};
}
