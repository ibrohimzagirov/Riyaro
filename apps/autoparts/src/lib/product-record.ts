/** The same declared facts are returned by stock, conversation and order cards. */
export const productRecordSql = `f.category,f.item_condition AS "itemCondition",f.sale_unit AS "saleUnit"`;
export type ProductRecordFacts = {category:string;itemCondition:'new'|'used'|'remanufactured'|null;saleUnit:'piece'|'set'|null};
export type ProductStorage = {
 version:number;warehouseId:string|null;warehouseName:string|null;warehouseStatus:string|null;locationId:string|null;locationName:string|null;
};
export type StorageOptions = {storage:ProductStorage;canEdit:boolean;warehouses:{id:string;name:string;locations:{id:string;name:string}[]}[]};
