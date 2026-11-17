"use client";
import {navigationBadgeLabel} from '@/lib/navigation-badges';
import {purchaseCopy} from '@/lib/purchase-policy';
import WorkspaceNavigation from './WorkspaceNavigation';
import {Search,CarFront,MessageSquare,FileText,UserRound,Bookmark,ShoppingBag,Store,Wrench,MapPin,ShieldCheck,Boxes,Settings2,UsersRound,type LucideIcon} from 'lucide-react';
import {storeSection,storeDeskCopy} from '@/lib/store-desk';
import type {Locale} from '@/lib/i18n';
export type AppAction='catalog'|'vehicles'|'messages'|'orders'|'account'|'saved'|'cart'|'store'|'workshop'|'branches'|'reviews'|'inventory'|'partners'|'settings';
const labels={ru:{catalog:'Поиск',vehicles:'Мои машины',messages:'Сообщения',orders:'Заявки',account:'Профиль',saved:'Избранное',cart:'Корзина',store:'Магазин',workshop:'Сервис',branches:'Филиалы',reviews:'Проверки',nav:'Разделы приложения',unread:'Есть новые сообщения'},en:{catalog:'Search',vehicles:'Vehicles',messages:'Messages',orders:'Requests',account:'Profile',saved:'Saved',cart:'Cart',store:'Store',workshop:'Workshop',branches:'Branches',reviews:'Reviews',nav:'App navigation',unread:'New messages'},ar:{catalog:'البحث',vehicles:'سياراتي',messages:'الرسائل',orders:'الطلبات',account:'حسابي',saved:'المحفوظات',cart:'السلة',store:'المتجر',workshop:'الورشة',branches:'الفروع',reviews:'المراجعات',nav:'أقسام التطبيق',unread:'رسائل جديدة'}};
const icons:Record<AppAction,LucideIcon>={catalog:Search,vehicles:CarFront,messages:MessageSquare,orders:FileText,account:UserRound,saved:Bookmark,cart:ShoppingBag,store:Store,workshop:Wrench,branches:MapPin,reviews:ShieldCheck,inventory:Boxes,partners:UsersRound,settings:Settings2};
export default function AppNavigation({locale,kind,view,sellerTab,unread,pendingOrders=0,busy,onNavigate}:{locale:Locale;kind:string;view:string;sellerTab:string;unread:number;pendingOrders?:number;busy:boolean;onNavigate:(action:AppAction)=>void}){
 const desk=storeDeskCopy(locale);const c={...labels[locale],inventory:desk.inventory,partners:desk.partners,settings:desk.settings,...(kind==='store'?{catalog:desk.catalog,orders:desk.orders}:{})};const personal=kind==='personal';
 const items:AppAction[]=personal?['catalog','vehicles','messages','orders','account','saved','cart']:kind==='store'?['orders','messages','inventory','catalog','partners','settings']:kind==='workshop'?['workshop','catalog','branches','account']:['reviews','account'];
 return <WorkspaceNavigation locale={locale} label={c.nav} busy={busy} items={items.map(action=>({id:action,label:personal&&action==='orders'?purchaseCopy(locale).history:c[action],icon:icons[action],active:kind==='store'?storeSection(view,sellerTab)===action:view===action||(action==='orders'&&view==='fitment'),count:action==='messages'?unread:action==='orders'?pendingOrders:0,countLabel:navigationBadgeLabel(locale,action==='orders'?'orders':'messages',action==='orders'?pendingOrders:unread),desktopOnly:personal&&['saved','cart'].includes(action),onClick:()=>onNavigate(action)}))}/>;
}
