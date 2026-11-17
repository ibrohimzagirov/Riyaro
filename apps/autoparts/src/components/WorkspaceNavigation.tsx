"use client";
import {useEffect,useRef} from 'react';
import {MoreHorizontal,type LucideIcon} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
export type NavigationItem={id:string;label:string;icon:LucideIcon;active:boolean;unread?:boolean;count?:number;countLabel?:string;desktopOnly?:boolean;onClick:()=>void};
export default function WorkspaceNavigation({locale,label,items,busy=false}:{locale:Locale;label:string;items:NavigationItem[];busy?:boolean}){
 const navRef=useRef<HTMLElement>(null);
 useEffect(()=>{const nav=navRef.current,root=nav?.closest<HTMLElement>('.native-app');if(!nav||!root)return;const update=()=>root.style.setProperty('--app-navigation-height',getComputedStyle(nav).flexDirection==='column'?'0px':`${Math.ceil(nav.getBoundingClientRect().height)}px`);const observer=new ResizeObserver(update);observer.observe(nav);update();return()=>{observer.disconnect();root.style.removeProperty('--app-navigation-height');};},[]);
 const visible=items.filter(item=>!item.desktopOnly),hasMore=visible.length>5;
 const more={ru:'Ещё',en:'More',ar:'المزيد'}[locale];
 const render=(item:NavigationItem)=>{const Icon=item.icon;return <button key={item.id} className={item.desktopOnly?'desktop-only':''} aria-current={item.active?'page':undefined} disabled={busy} onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');item.onClick();}}><Icon size={21}/><span>{item.label}</span>{!!item.count&&<b className="navigation-count" aria-label={item.countLabel} title={item.countLabel}>{item.count>99?'99+':new Intl.NumberFormat(locale).format(item.count)}</b>}{!item.count&&item.unread&&<i className="reply-dot" aria-label={{ru:'Есть новые сообщения',en:'New messages',ar:'رسائل جديدة'}[locale]}/>}</button>;};
 const main=hasMore?visible.slice(0,4):visible,extra=hasMore?visible.slice(4):[];
 return <nav ref={navRef} className="app-navigation" aria-label={label}><div className="app-navigation-brand"><img src="/app-icons/ghiyaro-icon-192.png" width={38} height={38} alt=""/><strong>{locale==='ar'?'غيارو':'Ghiyaro'}</strong></div>{main.map(render)}{extra.length>0&&<div className="nav-overflow-desktop">{extra.map(render)}</div>}{extra.length>0&&<details className="app-navigation-more" onKeyDown={event=>{if(event.key==='Escape'){event.currentTarget.removeAttribute('open');event.currentTarget.querySelector('summary')?.focus();}}}><summary className={extra.some(x=>x.active)?'active':''}><MoreHorizontal size={21}/><span>{more}</span>{extra.some(item=>(item.count??0)>0)&&<i className="reply-dot" aria-label={extra.filter(item=>(item.count??0)>0).map(item=>item.countLabel).join('; ')}/>}</summary><div>{extra.map(render)}</div></details>}{items.filter(item=>item.desktopOnly).map(render)}</nav>;
}
