import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import SellerOrderSheet from '../src/components/SellerOrderSheet';
import type {Order} from '../src/components/TradingWorkspace';
const base:Order={id:'market-demo-001-order-1',organizationId:'demo',buyerId:'buyer',buyerName:'Demo buyer',storeName:{ru:'Магазин',en:'Store',ar:'متجر'},city:'Riyadh',status:'submitted',version:1,currency:'SAR',fulfillment:'pickup_to_agree',createdAt:'2026-11-16T12:00:00Z',updatedAt:'2026-11-16T12:00:00Z',quote:{version:1,items:[],total:'42.00',createdAt:'2026-11-16T12:00:00Z',createdByRole:'buyer'},quotes:[],history:[],vehicle:null,demo:true,reserved:false,paid:false};
function render(order:Order){const noop=()=>{};return renderToStaticMarkup(createElement(SellerOrderSheet,{order,locale:'ru',busy:false,terms:createElement('div',null,'TERMS_CONTENT'),onBack:noop,onRefresh:noop,onMessage:noop,onAccept:noop,onUnavailable:noop,onEdit:noop}));}
test('closed orders show one terminal result, without terms, VIN or actionable order controls',()=>{for(const status of ['cancelled','rejected'] as const){const html=render({...base,status,workshopContext:{vin:'ZZZ00000000000001'},history:[{id:'1',action:status,actorRole:'buyer',version:1,reason:'Нет в наличии',createdAt:base.createdAt}]});assert.match(html,/Заказ отменён/);assert.match(html,/Все заказы/);assert.doesNotMatch(html,/TERMS_CONTENT|ZZZ00000000000001|Подтвердить заказ|Начать переписку|Изменить цену/);}});
test('pending order shows essential actions and asks for missing VIN in conversation',()=>{const html=render(base);assert.match(html,/Подтвердить заказ/);assert.match(html,/Отменить заказ/);assert.match(html,/Начать переписку/);assert.match(html,/VIN не указан/);assert.match(html,/Оплата в магазине при получении/);assert.match(html,/TERMS_CONTENT/);});
test('three consistent actions: waiting cannot confirm, confirmed can cancel but cannot confirm twice',()=>{
 const waiting=render({...base,status:'awaiting_customer'});assert.match(waiting,/disabled=""><svg[^]*?Подтвердить заказ/);assert.match(waiting,/Ждём решения покупателя/);
 const agreed=render({...base,status:'confirmed',canSellerCancel:true});assert.match(agreed,/Заказ подтверждён/);assert.match(agreed,/Отменить заказ/);assert.match(agreed,/Начать переписку/);assert.doesNotMatch(agreed,/Начать подготовку|Заказ принят|Готов к выдаче/);
 const completed=render({...base,status:'confirmed',canSellerCancel:false});assert.match(completed,/<button class="secondary-button" disabled="">Отменить заказ/);
});

test('seller header replaces metadata with a diagram while retaining order actions',()=>{
 const item={lineId:'line',offerId:'demo',brand:'NurTech Demo',partNumber:'DEMO-PADS-001',name:{ru:'Колодки',en:'Pads',ar:'فحمات'},stockStatus:'in_stock',availableQuantity:14} as Order['quote']['items'][number];
 const html=render({...base,quote:{...base.quote,items:[item]}});
 const header=html.match(/<header[^]*?<\/header>/)?.[0]??'';
 assert.match(header,/Увеличить схему: Колодки/);assert.match(header,/Учебная схема/);assert.match(header,/imagegen-v1\/brakes-400\.webp/);
 assert.doesNotMatch(header,/<time|DEMO-P-|<p>Заказ/);
 assert.match(html,/В наличии/);assert.match(html,/>14<\/b>/);assert.match(html,/Подтвердить заказ/);
});
test('unmapped or real items never inherit the synthetic schematic',()=>{
 for(const brand of ['Toyota','NurTech Demo']){
  const item={lineId:'line',offerId:'real',brand,partNumber:brand==='Toyota'?'DEMO-PADS-001':'UNKNOWN',name:{ru:'Деталь',en:'Part',ar:'قطعة'},stockStatus:'in_stock',availableQuantity:1} as Order['quote']['items'][number];
  const html=render({...base,quote:{...base.quote,items:[item]}});
  assert.match(html,/Схема пока не подключена/);assert.doesNotMatch(html,/Увеличить схему/);
 }
});
