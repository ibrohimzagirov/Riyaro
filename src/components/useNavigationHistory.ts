'use client';
import {useEffect,useRef,useState} from 'react';
import {parseRoute,routeUrl,type NavigationState} from '@/lib/navigation-state';

type ScrollEntry={entry:string;signature:string};
type ScrollContext=ScrollEntry&{committedSignature:string;ready:boolean;restoring:boolean;hasScrollTarget:boolean};
/** An old scroll frame cannot write into another entry or a page that is being replaced. */
export function canPersistNavigationScroll(captured:ScrollEntry,current:ScrollContext):boolean{
 return Boolean(current.ready&&!current.restoring&&!current.hasScrollTarget&&captured.entry&&captured.entry===current.entry&&captured.signature===current.signature&&current.signature===current.committedSignature);
}
/** Free text stays in this tab, under the account ID. URLs contain only route identifiers and safe filters. */
export function useNavigationHistory(state:NavigationState,account:string,ready:boolean,contentReady:boolean,onRestore:(state:NavigationState)=>Promise<void>){
 const signature=JSON.stringify([account,state]);
 const latest=useRef({state,account,onRestore,ready,signature});latest.current={state,account,onRestore,ready,signature};
 const initialized=useRef(false),restoring=useRef(false),replaceNext=useRef(false),mounted=useRef(false);
 const previous=useRef(''),searchRef=useRef({signature:'',id:null as string|null}),scrollTarget=useRef<number|null>(null),restoreSequence=useRef(0),scrollFrame=useRef<number|null>(null),scrollSequence=useRef(0);
 const [revision,setRevision]=useState(0);
 const ensureEntry=()=>{if(typeof history.state?.nurtechEntry!=='string')history.replaceState({...history.state,nurtechEntry:crypto.randomUUID()},'',location.href);return history.state.nurtechEntry as string;};
 const read=()=>{const p=new URLSearchParams(location.search),id=p.get('search');let values=null;try{values=id?JSON.parse(sessionStorage.getItem('nurtech.route.'+latest.current.account+'.'+id)??'null'):null;}catch{}return parseRoute(location.search,values);};
 const cancelScrollFrame=()=>{++scrollSequence.current;if(scrollFrame.current!==null){cancelAnimationFrame(scrollFrame.current);scrollFrame.current=null;}};
 const restore=()=>{
  const target=read();if(!target)return;
  ensureEntry();cancelScrollFrame();const seq=++restoreSequence.current;restoring.current=true;
  const saved=Number(history.state?.nurtechScroll??0);scrollTarget.current=Number.isFinite(saved)&&saved>=0?saved:0;
  void latest.current.onRestore(target).finally(()=>{requestAnimationFrame(()=>{
   if(!mounted.current||seq!==restoreSequence.current)return;
   restoring.current=false;replaceNext.current=true;previous.current='';setRevision(n=>n+1);
  });});
 };
 useEffect(()=>{
  mounted.current=true;ensureEntry();const nativeRestoration=history.scrollRestoration;history.scrollRestoration='manual';
  const currentContext=():ScrollContext=>({entry:history.state?.nurtechEntry??'',signature:latest.current.signature,committedSignature:previous.current,ready:latest.current.ready,restoring:restoring.current,hasScrollTarget:scrollTarget.current!==null});
  const position=()=>Math.max(0,document.scrollingElement?.scrollTop??window.scrollY);
  const persist=(captured:ScrollEntry,y:number)=>{if(canPersistNavigationScroll(captured,currentContext()))history.replaceState({...history.state,nurtechScroll:y},'',location.href);};
  // Capture before React's click/submit handler can replace a long page with a short one.
  // Waiting for the route effect would save the browser's already-clamped position instead.
  const capture=()=>{cancelScrollFrame();const current=currentContext();persist(current,position());};
  const pop=()=>restore();
  const scroll=()=>{
   const captured=currentContext();if(!canPersistNavigationScroll(captured,captured))return;
   const y=position();cancelScrollFrame();const seq=scrollSequence.current;
   scrollFrame.current=requestAnimationFrame(()=>{scrollFrame.current=null;if(seq===scrollSequence.current)persist(captured,y);});
  };
  window.addEventListener('popstate',pop);
  window.addEventListener('scroll',scroll,{passive:true});
  window.addEventListener('pointerdown',capture,true);window.addEventListener('keydown',capture,true);
  window.addEventListener('click',capture,true);window.addEventListener('submit',capture,true);
  return()=>{
   mounted.current=false;++restoreSequence.current;cancelScrollFrame();
   // React Strict Mode replays effects on the same refs; the next setup must restore anew.
   initialized.current=false;restoring.current=false;scrollTarget.current=null;previous.current='';
   window.removeEventListener('popstate',pop);window.removeEventListener('scroll',scroll);
   window.removeEventListener('pointerdown',capture,true);window.removeEventListener('keydown',capture,true);
   window.removeEventListener('click',capture,true);window.removeEventListener('submit',capture,true);
   if(history.scrollRestoration==='manual')history.scrollRestoration=nativeRestoration;
  };
 },[]);
 useEffect(()=>{
  if(!ready)return;
  if(!initialized.current){initialized.current=true;if(read()){restore();return;}replaceNext.current=true;}
  if(restoring.current||signature===previous.current)return;
  cancelScrollFrame();
  const privateSignature=JSON.stringify([account,state.query,state.brand]);
  if(searchRef.current.signature!==privateSignature){const id=state.query||state.brand?crypto.randomUUID():null;searchRef.current={signature:privateSignature,id};if(id)try{sessionStorage.setItem('nurtech.route.'+account+'.'+id,JSON.stringify({query:state.query,brand:state.brand}));}catch{}}
  const url=routeUrl(state,searchRef.current.id);previous.current=signature;
  if(replaceNext.current||location.pathname+location.search===url){history.replaceState({...history.state},'',url);replaceNext.current=false;}
  else{
   scrollTarget.current=null;++restoreSequence.current;
   // Keep Next's router metadata alongside this hook's own per-entry values.
   history.pushState({...history.state,nurtechEntry:crypto.randomUUID(),nurtechScroll:0},'',url);
   window.scrollTo({top:0,behavior:'instant'});
  }
 },[ready,account,signature,revision]);
 useEffect(()=>{
  if(!contentReady||scrollTarget.current===null||restoring.current)return;
  const y=scrollTarget.current,seq=restoreSequence.current;let frame=0,cancelled=false;
  const apply=()=>{
   if(cancelled||seq!==restoreSequence.current)return;
   if(document.documentElement.scrollHeight-innerHeight>=y||frame++>120){
    window.scrollTo({top:y,behavior:'instant'});
    // Keep generated scroll events from overwriting the saved target with a temporary
    // clamp while asynchronous content is still shorter than the previous page.
    requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!cancelled&&seq===restoreSequence.current)scrollTarget.current=null;}));
   }else requestAnimationFrame(apply);
  };
  requestAnimationFrame(apply);return()=>{cancelled=true;};
 },[contentReady,revision]);
}
