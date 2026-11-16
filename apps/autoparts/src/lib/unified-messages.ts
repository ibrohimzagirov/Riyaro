import type {ProductConversation} from './product-message-types';
export type OrderConversation={orderId:string;context:'buyer'|'seller';buyerName:string;storeName:Record<'ru'|'ar'|'en',string>;latestMessage:{id:string;text:string;createdAt:string};unreadCount:number};
export type InboxConversation={kind:'product';key:string;time:string;row:ProductConversation}|{kind:'order';key:string;time:string;row:OrderConversation};
export function unifiedConversations(products:ProductConversation[],orders:OrderConversation[]):InboxConversation[]{
 const rows:InboxConversation[]=[...products.map(row=>({kind:'product' as const,key:'product:'+row.id,time:row.latest?.createdAt??row.createdAt,row})),...orders.map(row=>({kind:'order' as const,key:'order:'+row.context+':'+row.orderId,time:row.latestMessage.createdAt,row}))];
 return rows.sort((a,b)=>(Date.parse(b.time)||0)-(Date.parse(a.time)||0)||a.key.localeCompare(b.key));
}
export function mergeInboxRows<T>(previous:T[],incoming:T[],key:(row:T)=>string):T[]{
 const map=new Map(previous.map(row=>[key(row),row]));
 for(const row of incoming)map.set(key(row),row);
 return [...map.values()];
}
