import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import SellerSelectionSheet,{type SelectionStockOffer} from '../src/components/SellerSelectionSheet';
import type {FitmentRequest} from '../src/lib/vehicle-types';
const base:FitmentRequest={id:'request',buyerId:'buyer',buyerName:'Demo buyer',organizationId:'demo',storeName:{ru:'Магазин',en:'Store',ar:'متجر'},city:'Riyadh',vehicle:null,contextMode:'general',linkedOrderId:null,offerId:null,query:'DEMO-AIR-001',category:'filters',message:'Нужен фильтр',status:'need_info',version:2,history:[{id:'reply',version:2,decision:'need_info',actorId:'seller',actorName:'Demo seller',actorRole:'owner',message:'Уточните VIN',offer:null,evidence:null,validUntil:null,createdAt:'2026-11-16T12:00:00Z'}],createdAt:'2026-11-16T12:00:00Z',updatedAt:'2026-11-16T12:00:00Z',demo:true};
function render(request:FitmentRequest,locale:'ru'|'en'|'ar'='ru',offers:SelectionStockOffer[]=[]){return renderToStaticMarkup(createElement(SellerSelectionSheet,{request,locale,offers,onReply:()=>{},onOpenOrder:()=>{},onMessages:()=>{}}));}
test('a request needing details explains who must reply, without invented vehicle or order price',()=>{const html=render(base);assert.match(html,/Ждём уточнений покупателя/);assert.match(html,/DEMO-AIR-001/);assert.doesNotMatch(html,/Уточните VIN/);assert.match(html,/Машина и VIN не указаны/);assert.match(html,/Выбрать деталь/);assert.match(html,/Перейти в сообщения/);assert.doesNotMatch(html,/Принять заказ|Итого|0,00|Автомобиль не указан/);});
test('converted requests link to their order and cannot send another selection reply',()=>{const html=render({...base,linkedOrderId:'order-1'});assert.match(html,/Создан заказ/);assert.match(html,/Открыть заказ/);assert.doesNotMatch(html,/Есть в наличии|Нет в наличии/);});
test('message content and reply history never appear in the order sheet in any locale',()=>{for(const locale of ['ru','en','ar'] as const){const html=render({...base,message:'PRIVATE_MESSAGE',history:[{...base.history[0],message:'PRIVATE_REPLY'}]},locale);assert.doesNotMatch(html,/PRIVATE_MESSAGE|PRIVATE_REPLY|selection-history/);}});

const stock:SelectionStockOffer={id:'part-1',branchId:'north',price:'59.00',currency:'SAR',quantity:7,stockStatus:'in_stock',checkedAt:'2026-11-16T12:00:00Z',salePackQuantity:1,vatIncluded:true};
test('requested amount and live stock are distinct and belong to the request branch',()=>{
 const request={...base,requestedQuantity:2,branchId:'north',offerId:'part-1'};
 const html=render(request,'ru',[stock]);assert.match(html,/Покупатель просит, шт./);assert.match(html,/<dd>2<\/dd>/);assert.match(html,/7.*шт\./);assert.match(html,/59,00/);assert.match(html,/Остаток проверен/);
 const otherBranch=render(request,'ru',[{...stock,branchId:'south',quantity:999}]);assert.doesNotMatch(otherBranch,/999/);assert.match(otherBranch,/Остаток не подтверждён/);
 const missing=render({...request,requestedQuantity:null},'ru',[{...stock,quantity:null,stockStatus:'unknown',price:null}]);assert.match(missing,/Не указано/);assert.doesNotMatch(missing,/59,00|selection-stock-count/);
 const empty=render(request,'ru',[{...stock,quantity:0}]);assert.match(empty,/Нет в наличии/);assert.match(empty,/selection-stock-count">0/);
 const packs=render(request,'ru',[{...stock,salePackQuantity:2}]);assert.match(packs,/selection-stock-count">14/);assert.match(packs,/Цена за упаковку/);
});

test('active reservation shows expiry and disables duplicate confirmation; cancellation remains available',()=>{
 const html=render({...base,requestedQuantity:1,offerId:'part-1',branchId:'north',reservation:{offerId:'part-1',quantity:1,salePacks:1,expiresAt:'2026-11-16T21:00:00Z',status:'active'}},'ru',[stock]);
 assert.match(html,/Бронь до.*23:59/);assert.match(html,/<button class="primary-button" disabled="">Бронь подтверждена/);assert.match(html,/Снять бронь/);assert.doesNotMatch(html,/Результат проверки|48 часов/);
});
