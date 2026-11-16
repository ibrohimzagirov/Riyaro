import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import SellerSelectionSheet from '../src/components/SellerSelectionSheet';
import type {FitmentRequest} from '../src/lib/vehicle-types';
const base:FitmentRequest={id:'request',buyerId:'buyer',buyerName:'Demo buyer',organizationId:'demo',storeName:{ru:'Магазин',en:'Store',ar:'متجر'},city:'Riyadh',vehicle:null,contextMode:'general',linkedOrderId:null,offerId:null,query:'DEMO-AIR-001',category:'filters',message:'Нужен фильтр',status:'need_info',version:2,history:[{id:'reply',version:2,decision:'need_info',actorId:'seller',actorName:'Demo seller',actorRole:'owner',message:'Уточните VIN',offer:null,evidence:null,validUntil:null,createdAt:'2026-11-16T12:00:00Z'}],createdAt:'2026-11-16T12:00:00Z',updatedAt:'2026-11-16T12:00:00Z',demo:true};
function render(request:FitmentRequest,locale:'ru'|'en'|'ar'='ru'){return renderToStaticMarkup(createElement(SellerSelectionSheet,{request,locale,onReply:()=>{},onOpenOrder:()=>{},onMessages:()=>{}}));}
test('a request needing details explains who must reply, without invented vehicle or order price',()=>{const html=render(base);assert.match(html,/Ждём уточнений покупателя/);assert.match(html,/DEMO-AIR-001/);assert.doesNotMatch(html,/Уточните VIN/);assert.match(html,/Машина и VIN не указаны/);assert.match(html,/Есть в наличии/);assert.match(html,/Перейти в сообщения/);assert.doesNotMatch(html,/Принять заказ|Итого|0,00|Автомобиль не указан/);});
test('converted requests link to their order and cannot send another selection reply',()=>{const html=render({...base,linkedOrderId:'order-1'});assert.match(html,/Создан заказ/);assert.match(html,/Открыть заказ/);assert.doesNotMatch(html,/Есть в наличии|Нет в наличии/);});
test('message content and reply history never appear in the order sheet in any locale',()=>{for(const locale of ['ru','en','ar'] as const){const html=render({...base,message:'PRIVATE_MESSAGE',history:[{...base.history[0],message:'PRIVATE_REPLY'}]},locale);assert.doesNotMatch(html,/PRIVATE_MESSAGE|PRIVATE_REPLY|selection-history/);}});
