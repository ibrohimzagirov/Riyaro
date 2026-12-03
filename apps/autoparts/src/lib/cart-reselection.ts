import {parseCartQuantity} from './cart-quantity';
import type {Locale} from './i18n';
export const cartReselectionCopy:Record<Locale,{action:string;hint:string}>={
 ru:{action:'Подобрать заново с VIN',hint:'У этой позиции не выбран автомобиль. Артикул и количество сохранятся для повторного подбора. Проверьте новое предложение и добавьте его в корзину, затем удалите эту старую позицию.'},
 en:{action:'Select again with VIN',hint:'This item has no vehicle. We will keep the part number and quantity for a new search. Review and add the new offer, then remove this old cart item.'},
 ar:{action:'إعادة الاختيار برقم الهيكل',hint:'لم تُحدد سيارة لهذا الصنف. سنحتفظ برقم القطعة والكمية لإعادة البحث. راجع العرض الجديد وأضفه إلى السلة، ثم احذف هذا الصنف القديم.'},
};
/** Preserve the edited pack quantity; never carry an old vehicle or price into a new selection. */
export function cartReselection(item:{offerId:string;partNumber:string;quantity:number;salePackQuantity?:number;comparisonIdentity?:{packQuantity:number}|null},draft?:string){
 const quantity=parseCartQuantity(draft??String(item.quantity));
 if(quantity===null)return null;
 return {offerId:item.offerId,partNumber:item.partNumber,quantity,salePackQuantity:item.salePackQuantity??item.comparisonIdentity?.packQuantity??1};
}
