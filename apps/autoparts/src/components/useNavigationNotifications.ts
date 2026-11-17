"use client";
import {useEffect,useState} from 'react';
import {api,ApiError} from './client-api';
export type NavigationCounts={pendingOrders:number;unreadMessages:number};
const empty:NavigationCounts={pendingOrders:0,unreadMessages:0};
export function useNavigationNotifications(scope:string,enabled:boolean){
 const [value,setValue]=useState<{scope:string;counts:NavigationCounts}|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();let pending=false,again=false;let scheduled:ReturnType<typeof setTimeout>|undefined;
  const refresh=async()=>{
   if(controller.signal.aborted||document.visibilityState==='hidden')return;
   if(pending){again=true;return;}pending=true;
   try{const counts=await api<NavigationCounts>('navigation-notifications','GET',undefined,{signal:controller.signal});if(!controller.signal.aborted)setValue({scope,counts});}
   catch(error){if(!controller.signal.aborted&&error instanceof ApiError&&[401,403,409].includes(error.status??0))setValue(null);}
   finally{pending=false;if(again&&!controller.signal.aborted){again=false;void refresh();}}
  };
  const changed=()=>{clearTimeout(scheduled);scheduled=setTimeout(()=>void refresh(),120);};
  void refresh();const timer=setInterval(()=>void refresh(),15000);
  window.addEventListener('ghiyaro:notifications-changed',changed);window.addEventListener('focus',changed);document.addEventListener('visibilitychange',changed);
  return()=>{controller.abort();clearTimeout(scheduled);clearInterval(timer);window.removeEventListener('ghiyaro:notifications-changed',changed);window.removeEventListener('focus',changed);document.removeEventListener('visibilitychange',changed);};
 },[scope,enabled]);
 return enabled&&value?.scope===scope?value.counts:empty;
}
