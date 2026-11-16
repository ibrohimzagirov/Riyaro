"use client";
import type {Locale} from '@/lib/i18n';
import {storeDeskCopy} from '@/lib/store-desk';
import type {SellerTab} from './SellerWorkspace';
export default function StoreSectionNavigation({locale,section,view,tab,messageMode,onTab,onView,onMessages}:{locale:Locale;section:'settings'|'messages';view:string;tab:string;messageMode:string;onTab:(tab:SellerTab)=>void;onView:(view:'branches'|'organization')=>void;onMessages:(mode:'products'|'orders')=>void}) {
 const c=storeDeskCopy(locale);
 const settings=[['store','profile'],['branches','branches'],['organization','organization'],['connections','connections'],['metrics','metrics']] as const;
 const messages=[['products','products'],['orders','orderChat'],['work','requests'],['issues','issues'],['today','summary']] as const;
 return <nav className="content-width store-section-navigation" aria-label={c[section]}>{section==='settings'?settings.map(([id,label])=><button key={id} aria-current={(view===id||view==='store'&&tab===id)?'page':undefined} onClick={()=>id==='branches'||id==='organization'?onView(id):onTab(id)}>{c[label]}</button>):messages.map(([id,label])=><button key={id} aria-current={(view==='messages'&&messageMode===id||view==='store'&&tab===id)?'page':undefined} onClick={()=>id==='products'||id==='orders'?onMessages(id):onTab(id)}>{c[label]}</button>)}</nav>;
}
