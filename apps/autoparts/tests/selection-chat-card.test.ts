import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import SelectionChatCard from '../src/components/SelectionChatCard';
import type {FitmentRequest,OfferBinding} from '../src/lib/vehicle-types';
const request:FitmentRequest={id:'request-1',buyerId:'buyer',buyerName:'Buyer',organizationId:'org',storeName:{ru:'Магазин',en:'Store',ar:'متجر'},city:'Riyadh',vehicle:null,contextMode:'general',linkedOrderId:null,offerId:null,query:'Воздушный фильтр',category:null,message:'PRIVATE MESSAGE',status:'submitted',version:1,history:[],createdAt:'2026-11-16T12:00:00Z',updatedAt:'2026-11-16T12:00:00Z',demo:true};
test('preview does not invent a price or quantity and excludes message content',()=>{
 const html=renderToStaticMarkup(createElement(SelectionChatCard,{request,locale:'ru',onOpen:()=>{}}));
 assert.match(html,/Открыть заявку: Воздушный фильтр/);assert.match(html,/Количество не указано/);assert.doesNotMatch(html,/SAR|PRIVATE MESSAGE/);
});
test('preview uses the latest exact proposal and labels pack pricing correctly',()=>{
 const offer:OfferBinding={offerId:'offer',organizationId:'org',partNumber:'AIR',brand:'Demo',category:'filters',comparisonIdentity:null,price:'59.00',currency:'SAR',vatIncluded:true,sourceRevision:1,sourceUpdatedAt:request.createdAt,salePackQuantity:2};
 const event={id:'1',version:2,decision:'confirmed' as const,actorId:'seller',actorName:'Seller',actorRole:'owner',message:null,offer,evidence:null,validUntil:null,createdAt:request.createdAt};
 const row={...request,requestedQuantity:2,history:[event,{...event,id:'2',version:3,offer:{...offer,price:'79.00'}}]};
 for(const locale of ['ru','ar','en'] as const){const html=renderToStaticMarkup(createElement(SelectionChatCard,{request:row,locale,onOpen:()=>{}}));assert.match(html,/79[,.]00/);assert.doesNotMatch(html,/59[,.]00/);if(locale==='ru')assert.match(html,/за упаковку/);}
});
