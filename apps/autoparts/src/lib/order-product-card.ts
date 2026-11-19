import type {Order,CartItem} from '../components/TradingWorkspace';
import type {ProductSnapshot} from './product-message-types';
/** Display the initial order terms; current price and stock are loaded only on opening. */
export function orderProductCards(order:Order):ProductSnapshot[]{
 const items=order.quotes.find(q=>q.version===1)?.items??order.quote.items;
 return items.map((item:CartItem)=>({
  offerId:item.offerId,name:item.name,partNumber:item.partNumber,brand:item.brand,price:item.price,
  currency:order.currency,vatIncluded:item.vatIncluded,stockStatus:item.stockStatus,checkedAt:item.checkedAt,
  quantity:item.quantity,photos:item.photos??[],storeName:item.storeName??order.storeName,
  branch:item.branch??order.branch??{id:item.branchId??order.branchId??'',name:'',city:order.city,address:null,pickupAvailable:false,hours:'',workPhone:''},
  vehicle:(item.vehicle??order.vehicle)?{nickname:(item.vehicle??order.vehicle)!.nickname,details:(item.vehicle??order.vehicle)!.details,vinLast4:(item.vehicle??order.vehicle)!.vinLast4}:null,
  fitment:item.fitment?.status??'not_checked'
 }));
}
