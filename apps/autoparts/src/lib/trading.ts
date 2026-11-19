import {readConversationProduct} from './conversation-product';
import {hasOrderVin} from './purchase-policy';
import {availableStockSql,availableStockStatusSql} from './reservation-stock';
import {allowedBranchIds} from './branches';
import {publicBranchSql,samePublicBranch,type PublicBranch} from './public-branch';
import {documentBranchIds,requireDocumentBranch} from './document-branch';
import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from './db';
import {getVehicleSnapshot,getFitmentEvidence} from './vehicles';
import type {VehicleSnapshot,FitmentResult} from './vehicle-types';
import type { DemoUser } from './server';
import type {ComparisonIdentity} from './catalog-comparison';
import {offerComparison,priceColumnsSql,type OfferPurchaseMetadata} from './offer-purchase';
import { historyPage, historyTimestamp } from './history-pagination';

type Texts = { ar: string; en: string; ru: string };
export type CartItem = Partial<OfferPurchaseMetadata> & {
  photos?:string[]; lineId: string; vehicle?: VehicleSnapshot; fitment?: FitmentResult; contextMode?: 'general' | 'vehicle'; comparisonIdentity?: ComparisonIdentity | null;
  quoteFitmentConfirmation?: {quoteVersion:number;authorId:string;authorName:string;checkedAt:string;price:string;vehicleId:string;vehicleVersion:number};
  branchId?:string;branch?:PublicBranch|null; offerId: string; organizationId: string; storeName: Texts; city: string;
  partNumber: string; brand: string; name: Texts; price: string; quantity: number;
  availableQuantity: number | null; stockStatus: 'in_stock' | 'out_of_stock' | 'unknown' | 'preorder';
  checkedAt: string; vatIncluded: true; availabilityAcknowledged: boolean;
};
export class TradingError extends Error {
  constructor(public code: string, public status = 400, public details?: unknown) { super(code); }
}
export function moneyToHalalas(value: unknown): bigint {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,7})\.\d{2}$/.test(value)) throw new TradingError('INVALID_PRICE', 422);
  return BigInt(value.replace('.', ''));
}
export function halalasToMoney(value: bigint): string {
  if (value < 0n) throw new TradingError('INVALID_PRICE', 422);
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;
}
function total(items: CartItem[]): bigint { return items.reduce((sum, item) => sum + moneyToHalalas(item.price) * BigInt(item.quantity), 0n); }
function quantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 999) throw new TradingError('INVALID_QUANTITY', 422);
  return value;
}
function version(value: unknown, actual: number): void {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) throw new TradingError('INVALID_VERSION', 422);
  if (value !== actual) throw new TradingError('VERSION_CONFLICT', 409, { currentVersion: actual });
}
function onlyKeys(input: Record<string, unknown>, keys: string[]) {
  if (Object.keys(input).some(key => !keys.includes(key))) throw new TradingError('INVALID_INPUT', 422);
}
function buyer(user: DemoUser) { if (!['buyer', 'owner', 'staff'].includes(user.role)) throw new TradingError('FORBIDDEN', 403); }
async function cartLock(client: PoolClient, user: DemoUser) {
  buyer(user);
  await client.query('INSERT INTO carts(buyer_id) VALUES($1) ON CONFLICT DO NOTHING', [user.id]);
  return (await client.query('SELECT version FROM carts WHERE buyer_id=$1 FOR UPDATE', [user.id])).rows[0].version as number;
}
async function cartItems(client: PoolClient, userId: string): Promise<CartItem[]> {
  return (await client.query('SELECT snapshot,line_id FROM cart_items WHERE buyer_id=$1 ORDER BY offer_id,line_id', [userId])).rows.map(row => ({...row.snapshot,lineId:row.line_id}));
}
async function cart(client: PoolClient, userId: string) {
  const row = (await client.query('SELECT version FROM carts WHERE buyer_id=$1', [userId])).rows[0];
  const items = await cartItems(client, userId);
  return { id: userId, version: row.version as number, currency: 'SAR' as const, total: halalasToMoney(total(items)), items };
}
async function bumpCart(client: PoolClient, userId: string) {
  await client.query('UPDATE carts SET version=version+1,updated_at=now() WHERE buyer_id=$1', [userId]);
}
async function offer(client: PoolClient, id: string,allowClosing=false): Promise<Omit<CartItem, 'lineId' | 'vehicle' | 'fitment' | 'quoteFitmentConfirmation' | 'quantity' | 'availabilityAcknowledged'>> {
  const row = (await client.query(`SELECT f.id AS "offerId",f.organization_id AS "organizationId",o.name AS "storeName",b.city,f.branch_id AS "branchId",${publicBranchSql} AS branch,
    f.part_number AS "partNumber",f.brand,f.name,f.photos,f.category,f.price::text,${availableStockSql} AS "availableQuantity",${availableStockStatusSql} AS "stockStatus",
    f.checked_at AS "checkedAt",f.vat_included AS "vatIncluded",f.currency,${priceColumnsSql}
    FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=f.organization_id
    WHERE f.id=$1 AND f.is_fixture=true AND f.published=true AND o.restricted=false AND o.public_listing=true AND (b.status='active' OR ($2::boolean AND b.status='closing')) FOR SHARE OF f,o,b`, [id,allowClosing])).rows[0];
  if (!row) throw new TradingError('OFFER_UNAVAILABLE', 409, { offerId: id });
  if(row.price===null)throw new TradingError('PRICE_ON_REQUEST',409,{offerId:id});
  if (row.currency !== 'SAR' || row.vatIncluded !== true) throw new TradingError('OFFER_UNAVAILABLE', 409, { offerId: id });
  row.comparisonIdentity = offerComparison({...row,id:row.offerId});
  delete row.category;
  delete row.currency;
  row.checkedAt = new Date(row.checkedAt).toISOString();
  if(moneyToHalalas(row.price)<=0n)throw new TradingError('INVALID_PRICE',422);
  return row;
}
function minimumPurchase(item:Pick<CartItem,'offerId'|'minimumSalePacks'>,amount:number){if(amount<(item.minimumSalePacks??1))throw new TradingError('MINIMUM_PURCHASE_REQUIRED',422,{offerId:item.offerId,minimumSalePacks:item.minimumSalePacks??1});}
function available(item: Pick<CartItem, 'offerId' | 'stockStatus' | 'availableQuantity'>, amount: number, acknowledged: boolean) {
  if (item.stockStatus === 'out_of_stock') throw new TradingError('OUT_OF_STOCK', 409, { offerId: item.offerId });
  if (item.stockStatus === 'in_stock' && (item.availableQuantity === null || amount > item.availableQuantity)) throw new TradingError('INSUFFICIENT_STOCK', 409, { offerId: item.offerId, availableQuantity: item.availableQuantity });
  if (['unknown', 'preorder'].includes(item.stockStatus) && !acknowledged) throw new TradingError('AVAILABILITY_ACK_REQUIRED', 422, { offerId: item.offerId });
}
function combinedQuantity(items:CartItem[],offerId:string){return items.filter(i=>i.offerId===offerId).reduce((sum,i)=>sum+i.quantity,0);}
function sameComparison(a:ComparisonIdentity|null|undefined,b:ComparisonIdentity|null|undefined) {
  return !a && !b || !!a && !!b && a.condition===b.condition && a.saleUnit===b.saleUnit && a.packQuantity===b.packQuantity && a.variant===b.variant;
}
function sameOffer(a: CartItem, b: Omit<CartItem, 'lineId' | 'vehicle' | 'fitment' | 'quoteFitmentConfirmation' | 'quantity' | 'availabilityAcknowledged'>) {
  return a.price === b.price && a.availableQuantity === b.availableQuantity && a.stockStatus === b.stockStatus && a.organizationId === b.organizationId
    && a.partNumber === b.partNumber && a.brand === b.brand && a.vatIncluded === b.vatIncluded && JSON.stringify(a.name) === JSON.stringify(b.name)
    && a.city === b.city && JSON.stringify(a.storeName) === JSON.stringify(b.storeName)
    && (a.salePackQuantity??1)===(b.salePackQuantity??1) && (a.minimumSalePacks??1)===(b.minimumSalePacks??1) && (a.partKind??'unspecified')===(b.partKind??'unspecified')
    && (a.itemCondition??null)===(b.itemCondition??null) && (a.saleUnit??null)===(b.saleUnit??null) && (a.offerVariant??null)===(b.offerVariant??null)
    && sameComparison(a.comparisonIdentity,b.comparisonIdentity) && samePublicBranch(a.branch,b.branch);
}
function publicOfferReview(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TradingError('INVALID_INPUT',422);
  const value = input as Record<string,unknown>;
  if (['id','partNumber','brand','category','price','currency','stockStatus'].some(key => typeof value[key] !== 'string') || typeof value.vatIncluded !== 'boolean' || !(value.quantity === null || Number.isInteger(value.quantity))) throw new TradingError('INVALID_INPUT',422);
  const salePackQuantity=value.salePackQuantity??1,minimumSalePacks=value.minimumSalePacks??1,partKind=value.partKind??'unspecified';
  if(!Number.isSafeInteger(salePackQuantity)||Number(salePackQuantity)<1||Number(salePackQuantity)>999||!Number.isSafeInteger(minimumSalePacks)||Number(minimumSalePacks)<1||Number(minimumSalePacks)>999||!['original','analog','unspecified'].includes(String(partKind)))throw new TradingError('INVALID_INPUT',422);
  const identity = value.comparisonIdentity as ComparisonIdentity | null;
  if (identity !== null && (!identity || typeof identity !== 'object')) throw new TradingError('INVALID_INPUT',422);
  return {salePackQuantity,minimumSalePacks,partKind,branch:value.branch??null,id:value.id,partNumber:value.partNumber,brand:value.brand,category:value.category,price:value.price,currency:value.currency,vatIncluded:value.vatIncluded,stockStatus:value.stockStatus,quantity:value.quantity,
    comparisonIdentity:identity ? {condition:identity.condition,saleUnit:identity.saleUnit,packQuantity:identity.packQuantity,variant:identity.variant} : null};
}
function changedOfferSnapshot(previous: CartItem, fresh: Awaited<ReturnType<typeof offer>>): CartItem {
  return { ...previous, ...fresh, fitment: previous.vehicle
    ? {status:'needs_check',evidence:[],reason:'OFFER_CHANGED_RECHECK_REQUIRED'} : generalContext().fitment,
    availabilityAcknowledged: previous.availabilityAcknowledged && previous.stockStatus === fresh.stockStatus };
}
async function checkedVehicleFitment(client:PoolClient,user:DemoUser,vehicleId:unknown,vehicleVersion:unknown,offerId:string,allowClosing=false) {
  if(typeof vehicleId!=='string'||!vehicleId) throw new TradingError('VEHICLE_REQUIRED',422);
  const vehicle=await getVehicleSnapshot(client,user.id,vehicleId,vehicleVersion);
  const fitment=await getFitmentEvidence(client,user.id,vehicle,offerId,allowClosing);
  if(!['source_confirmed','seller_confirmed'].includes(fitment.status)) throw new TradingError(fitment.status==='incompatible'?'FITMENT_INCOMPATIBLE':'FITMENT_CONFIRMATION_REQUIRED',409,{offerId});
  return {vehicle,fitment,contextMode:'vehicle' as const};
}

function generalContext() { return { contextMode: 'general' as const, fitment: { status: 'not_checked' as const, evidence: [], reason: 'NO_VEHICLE_SELECTED' } }; }
async function checkedItemContext(client:PoolClient,user:DemoUser,item:Pick<CartItem,'vehicle'|'contextMode'|'offerId'>) {
  if (item.vehicle) return checkedVehicleFitment(client,user,item.vehicle.id,item.vehicle.version,item.offerId);
  if (item.contextMode === 'general') return generalContext();
  throw new TradingError('VEHICLE_REQUIRED',422);
}

async function getOrder(client: PoolClient, id: string, user: DemoUser, lock = false) {
  buyer(user);
  const sellerOrg = ['owner', 'staff'].includes(user.role) ? user.organizationId : null;
  const row = (await client.query(`SELECT * FROM trade_orders WHERE id=$1 AND ((buyer_id=$2 AND buyer_organization_id IS NULL) OR organization_id=$3 OR (buyer_organization_id=$4 AND buyer_branch_id=ANY($5::text[]))) ${lock ? 'FOR UPDATE' : ''}`, [id, user.id, sellerOrg,user.workspace.kind==='workshop'?user.workspace.organizationId:null,user.workspace.kind==='workshop'?await allowedBranchIds(client,user,'workshop.purchase'):[]])).rows[0];
  if (!row) throw new TradingError('ORDER_NOT_FOUND', 404);
  if(user.workspace.kind==='store')await requireDocumentBranch(client,user,row.branch_id,'seller.orders');
  return row;
}
async function orderView(client: PoolClient, row: Record<string, unknown>) {
  const quotes = (await client.query('SELECT version,items,total_halalas,created_by_role,created_at FROM order_quotes WHERE order_id=$1 ORDER BY version', [row.id])).rows.map(q => ({ version: q.version as number, items: q.items as CartItem[], total: halalasToMoney(BigInt(q.total_halalas)), createdAt: q.created_at, createdByRole: q.created_by_role }));
  const history = (await client.query('SELECT id::text,action,actor_role AS "actorRole",version,reason,created_at AS "createdAt" FROM order_events WHERE order_id=$1 ORDER BY order_events.id', [row.id])).rows;
  const recipient = row.recipient_snapshot as { storeName: Texts; city: string };
  const completed=(await client.query("SELECT 1 FROM seller_fulfillments WHERE order_id=$1 AND status='completed'",[row.id])).rowCount!>0;
  return { canSellerCancel:['submitted','awaiting_customer','confirmed'].includes(String(row.status))&&!completed,workshopContext:row.workshop_context??null,buyerOrganizationId:row.buyer_organization_id??null,buyerBranchId:row.buyer_branch_id??null,id: row.id, buyerId: row.buyer_id, organizationId: row.organization_id, storeName: recipient.storeName, city: recipient.city, branchId:row.branch_id,branch:(row.recipient_snapshot as {branch?:PublicBranch}).branch??null, buyerName: row.buyer_name,
    vehicle: row.vehicle_snapshot??null, contextMode: row.context_mode ?? (row.vehicle_snapshot ? 'vehicle' : 'legacy'), sourceRequestId: row.source_request_id ?? null, status: row.status, version: row.current_version, currency: 'SAR', fulfillment: 'pickup_to_agree', createdAt: row.created_at, updatedAt: row.updated_at,
    quote: quotes.find(q => q.version === row.current_version)!, quotes, history, demo: true, reserved: false, paid: false };
}
async function event(client: PoolClient, id: string, user: DemoUser, action: string, quoteVersion: number, reason: string | null = null) {
  await client.query('INSERT INTO order_events(order_id,action,actor_id,actor_role,version,reason) VALUES($1,$2,$3,$4,$5,$6)', [id, action, user.id, user.role, quoteVersion, reason]);
}
async function addQuote(client: PoolClient, orderId: string, quoteVersion: number, user: DemoUser, items: CartItem[]) {
  await client.query('INSERT INTO order_quotes(order_id,version,items,total_halalas,created_by,created_by_role) VALUES($1,$2,$3,$4,$5,$6)', [orderId, quoteVersion, JSON.stringify(items), total(items).toString(), user.id, user.role]);
}
function reasonText(value: unknown, required = false): string | null {
  if (value === undefined && !required) return null;
  if (typeof value !== 'string' || value.length > 500 || (required && !value.trim())) throw new TradingError('INVALID_REASON', 422);
  return value.trim() || null;
}
/** Conversion shares the caller transaction and never modifies its existing cart. */
export async function createSelectionOrder(client:PoolClient,user:DemoUser,requestId:string,offerId:string,vehicle:VehicleSnapshot|null,amount:unknown,acknowledged:boolean) {
  buyer(user);
  if(!hasOrderVin(vehicle?.vin))throw new TradingError('ORDER_VIN_REQUIRED',422);
  const count = quantity(amount);
  const fresh = await offer(client,offerId,true);
  minimumPurchase(fresh,count);
  available(fresh,count,acknowledged);
  const context = vehicle ? await checkedVehicleFitment(client,user,vehicle.id,vehicle.version,offerId,true) : generalContext();
  const item:CartItem = {...fresh,...context,lineId:randomUUID(),quantity:count,availabilityAcknowledged:acknowledged};
  const id = randomUUID();
  await client.query("INSERT INTO trade_orders(id,buyer_id,organization_id,buyer_name,recipient_snapshot,vehicle_snapshot,context_mode,source_request_id,branch_id,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,'submitted')", [id,user.id,fresh.organizationId,user.name,{storeName:fresh.storeName,city:fresh.city,branch:fresh.branch},vehicle,vehicle?'vehicle':'general',requestId,fresh.branchId]);
  await addQuote(client,id,1,user,[item]);
  await event(client,id,user,'submitted',1);
  return orderView(client,await getOrder(client,id,user));
}
export async function readLinkedOrder(client:PoolClient,id:string,user:DemoUser) { return orderView(client,await getOrder(client,id,user)); }
type Dependencies = { body: (request: Request) => Promise<Record<string, unknown>>; currentUser: (request: Request, client: PoolClient, lock: boolean) => Promise<DemoUser | null> };

/** Called only after the existing local-demo and same-origin gates. Every command rereads the current DB identity. */
export async function tradingRoute(request: Request, path: string[], deps: Dependencies): Promise<unknown> {
  const input = request.method === 'GET' ? {} : await deps.body(request);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // READ COMMITTED plus row locks serializes cart and order commands. No stock reservation is made.
    const user = await deps.currentUser(request, client, true);
    if (!user) throw new TradingError('AUTH_REQUIRED', 401);
    const result = await dispatchTrade(client, request.method, path, input, user, new URL(request.url).searchParams);
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}
export async function dispatchTrade(client: PoolClient, method: string, path: string[], input: Record<string, unknown>, user: DemoUser, params: URLSearchParams): Promise<unknown> {
  const view = params.get('view');
  if (path[0] === 'cart') {
    const currentVersion = await cartLock(client, user);
    if (method === 'GET' && path.length === 1) return { cart: await cart(client, user.id) };
    let addAction: { key: string; hash: string } | null = null;
    if (method === 'POST' && path.length === 2 && path[1] === 'items' && input.idempotencyKey !== undefined) {
      onlyKeys(input, ['offerId','quantity','expectedVersion','availabilityAcknowledged','vehicleId','vehicleVersion','idempotencyKey','reviewedOffer']);
      if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw new TradingError('INVALID_IDEMPOTENCY_KEY',422);
      const hash = createHash('sha256').update(JSON.stringify({offerId:input.offerId,quantity:input.quantity,vehicleId:input.vehicleId ?? null,vehicleVersion:input.vehicleVersion ?? null,availabilityAcknowledged:input.availabilityAcknowledged === true,reviewedOffer:input.reviewedOffer === undefined ? null : publicOfferReview(input.reviewedOffer)})).digest('hex');
      const prior = (await client.query('SELECT payload_hash FROM cart_add_requests WHERE buyer_id=$1 AND idempotency_key=$2',[user.id,input.idempotencyKey])).rows[0];
      if (prior) {
        if (prior.payload_hash !== hash) throw new TradingError('IDEMPOTENCY_CONFLICT',409);
        return {cart:await cart(client,user.id),replayed:true};
      }
      addAction = {key:input.idempotencyKey,hash};
    }
    version(input.expectedVersion, currentVersion);
    if (method === 'POST' && path[1] === 'refresh' && path.length === 2) {
      onlyKeys(input, ['expectedVersion', 'availabilityAcknowledged', 'reviewedOffers']);
      const items = await cartItems(client, user.id);
      const reviewed = input.reviewedOffers;
      if (reviewed !== undefined && (!Array.isArray(reviewed) || reviewed.length !== items.length || reviewed.some(item => !item || typeof item !== 'object' || typeof item.lineId !== 'string') || new Set(reviewed.map(item => item.lineId)).size !== items.length)) throw new TradingError('INVALID_INPUT', 422);
      const prepared = []; const changes = [];
      for (const item of items) {
        const fresh = await offer(client, item.offerId);
        if (Array.isArray(reviewed)) {
          const accepted = reviewed.find(value => value.lineId === item.lineId);
          if (!accepted || accepted.offerId !== item.offerId) throw new TradingError('INVALID_INPUT', 422);
          if (!sameOffer(accepted, fresh)) changes.push({ lineId:item.lineId, offerId:item.offerId, previous:item, current:changedOfferSnapshot(item,fresh) });
        }
        prepared.push({item,fresh});
      }
      if (changes.length) throw new TradingError('CART_OFFERS_CHANGED', 409, { changes });
      for (const {item,fresh} of prepared) {
        const acknowledged = input.availabilityAcknowledged === true || (item.availabilityAcknowledged && fresh.stockStatus === item.stockStatus);
        minimumPurchase(fresh,item.quantity);
        available(fresh, combinedQuantity(items,item.offerId), acknowledged);
        const context = await checkedItemContext(client, user, item);
        await client.query('UPDATE cart_items SET snapshot=$1 WHERE buyer_id=$2 AND line_id=$3', [{ ...fresh, ...context, lineId:item.lineId, quantity: item.quantity, availabilityAcknowledged: acknowledged }, user.id, item.lineId]);
      }
      await bumpCart(client, user.id);
      return { cart: await cart(client, user.id) };
    }
    if (path[1] === 'items' && ((method === 'POST' && path.length === 2) || (['PATCH', 'DELETE'].includes(method) && path.length === 3))) {
      onlyKeys(input, method === 'DELETE' ? ['expectedVersion'] : method === 'POST' ? ['offerId','quantity','expectedVersion','availabilityAcknowledged','vehicleId','vehicleVersion','idempotencyKey','reviewedOffer'] : ['quantity','expectedVersion','availabilityAcknowledged']);
      const id = method === 'POST' ? input.offerId : path[2];
      if (typeof id !== 'string' || !id || id.length > 100) throw new TradingError('INVALID_OFFER', 422);
      const priorRow = method === 'POST'
        ? (await client.query("SELECT snapshot,line_id FROM cart_items WHERE buyer_id=$1 AND offer_id=$2 AND ((snapshot->'vehicle'->>'id'=$3 AND snapshot->'vehicle'->>'version'=$4) OR ($3 IS NULL AND snapshot->>'contextMode'='general'))", [user.id,id,typeof input.vehicleId==='string'&&input.vehicleId?input.vehicleId:null,String(input.vehicleVersion??'')])).rows[0]
        : (await client.query('SELECT snapshot,line_id FROM cart_items WHERE buyer_id=$1 AND line_id=$2', [user.id,id])).rows[0];
      const prior = priorRow ? {...priorRow.snapshot,lineId:priorRow.line_id} as CartItem : undefined;
      if (method !== 'POST' && !prior) throw new TradingError('CART_ITEM_NOT_FOUND', 404);
      if (method === 'DELETE') await client.query('DELETE FROM cart_items WHERE buyer_id=$1 AND line_id=$2', [user.id,id]);
      else {
        const offerId=method==='POST'?id:prior!.offerId;
        const amount=quantity(quantity(input.quantity)+(method==='POST'?prior?.quantity??0:0));
        const fresh=await offer(client,offerId);
        if (prior && !sameOffer(prior,fresh)) throw new TradingError('CART_OFFERS_CHANGED',409,{changes:[{lineId:prior.lineId,offerId,previous:prior,current:changedOfferSnapshot(prior,fresh)}]});
        if (method === 'POST' && input.reviewedOffer !== undefined) {
          const reviewed = publicOfferReview(input.reviewedOffer);
          // offer() already holds a share lock, so category and all terms stay consistent here.
          const category = (await client.query('SELECT category FROM offers WHERE id=$1',[offerId])).rows[0].category;
          const current = publicOfferReview({id:offerId,...fresh,category,currency:'SAR',quantity:fresh.availableQuantity});
          if (JSON.stringify(reviewed) !== JSON.stringify(current)) throw new TradingError('OFFER_CHANGED',409,{offerId,current});
        }
        const acknowledged=input.availabilityAcknowledged===true||(prior?.availabilityAcknowledged===true&&prior.stockStatus===fresh.stockStatus);
        minimumPurchase(fresh,amount);
        const siblings=await cartItems(client,user.id);
        available(fresh,amount+combinedQuantity(siblings.filter(item=>item.lineId!==prior?.lineId),offerId),acknowledged);
        const hasVehicle = input.vehicleId !== null && input.vehicleId !== undefined && input.vehicleId !== '';
        if (method === 'POST' && !hasVehicle && input.vehicleVersion !== undefined && input.vehicleVersion !== null) throw new TradingError('VEHICLE_REQUIRED',422);
        const context = method === 'POST' ? (hasVehicle ? await checkedVehicleFitment(client,user,input.vehicleId,input.vehicleVersion,offerId) : generalContext()) : await checkedItemContext(client,user,prior!);
        if (!prior && (await cartItems(client,user.id)).length>=100) throw new TradingError('CART_LIMIT',422);
        const lineId=prior?.lineId??randomUUID();
        await client.query('INSERT INTO cart_items(buyer_id,offer_id,line_id,snapshot) VALUES($1,$2,$3,$4) ON CONFLICT(buyer_id,line_id) DO UPDATE SET snapshot=EXCLUDED.snapshot',[user.id,offerId,lineId,{...fresh,...context,lineId,quantity:amount,availabilityAcknowledged:acknowledged}]);
      }
      await bumpCart(client,user.id);
      if (addAction) await client.query('INSERT INTO cart_add_requests(buyer_id,idempotency_key,payload_hash) VALUES($1,$2,$3)',[user.id,addAction.key,addAction.hash]);
      return {cart:await cart(client,user.id),...(addAction ? {replayed:false} : {})};
    }
    throw new TradingError('NOT_FOUND', 404);
  }
  if (path[0] !== 'orders') throw new TradingError('NOT_FOUND', 404);
  if (path.length === 1 && method === 'GET') {
    buyer(user);
    if (view !== null && view !== 'seller') throw new TradingError('INVALID_INPUT', 422);
    const sellerView = view === 'seller';
    if (sellerView && (!['owner', 'staff'].includes(user.role) || !user.organizationId)) throw new TradingError('FORBIDDEN', 403);
    const branchIds=sellerView?await documentBranchIds(client,user,'seller.orders'):null;
    const page = historyPage(params, `orders:${sellerView ? 'seller:'+user.organizationId+':'+branchIds!.join(',') : 'buyer:'+user.id}`, () => { throw new TradingError('INVALID_PAGINATION', 422); });
    const rows = (await client.query(`SELECT *,${historyTimestamp} FROM trade_orders WHERE ${sellerView ? 'organization_id' : 'buyer_id'}=$1 AND (${sellerView ? 'true' : 'buyer_organization_id IS NULL'})
      AND ($5::text[] IS NULL OR branch_id=ANY($5::text[])) AND ($2::timestamptz IS NULL OR (created_at,id)<($2::timestamptz,$3::text)) ORDER BY created_at DESC,id DESC LIMIT $4 FOR SHARE`, [sellerView ? user.organizationId : user.id,page.at,page.id,page.limit+1,branchIds])).rows;
    const orders = [];
    for (const row of rows.slice(0,page.limit)) orders.push(await orderView(client, row));
    return { orders, nextCursor: page.next(rows) };
  }
  if (path.length === 1 && method === 'POST') {
    buyer(user); onlyKeys(input, ['idempotencyKey', 'cartVersion']);
    if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw new TradingError('INVALID_IDEMPOTENCY_KEY', 422);
    const currentVersion = await cartLock(client, user);
    const prior = (await client.query('SELECT cart_version,order_ids FROM checkout_requests WHERE buyer_id=$1 AND idempotency_key=$2', [user.id, input.idempotencyKey])).rows[0];
    if (prior) {
      if (input.cartVersion !== prior.cart_version) throw new TradingError('IDEMPOTENCY_CONFLICT', 409);
      const orders = [];
      for (const id of prior.order_ids as string[]) orders.push(await orderView(client, await getOrder(client, id, user, true)));
      return { orders, replayed: true };
    }
    version(input.cartVersion, currentVersion);
    const items = await cartItems(client, user.id);
    if (!items.length) throw new TradingError('CART_EMPTY', 422);
    if(items.some(item=>!hasOrderVin(item.vehicle?.vin)))throw new TradingError('ORDER_VIN_REQUIRED',422);
    const changes = [];
    const checkedItems:CartItem[]=[];
    for (const item of items) {
      const fresh=await offer(client,item.offerId);
      if(sameOffer(item,fresh)){minimumPurchase(fresh,item.quantity);available(fresh,combinedQuantity(items,item.offerId),item.availabilityAcknowledged);}
      const context=await checkedItemContext(client,user,item);
      if(!sameOffer(item,fresh)) changes.push({lineId:item.lineId,offerId:item.offerId,previous:item,current:{...fresh,...context,lineId:item.lineId,quantity:item.quantity,availabilityAcknowledged:item.availabilityAcknowledged}});
      checkedItems.push({...item,...context});
    }
    if(changes.length) throw new TradingError('CART_OFFERS_CHANGED',409,{changes});
    const ids:string[]=[];
    const groups=new Map<string,CartItem[]>();
    for(const item of checkedItems){
      const key=JSON.stringify([item.organizationId,item.branchId,item.vehicle?.id ?? 'general',item.vehicle?.version ?? null]);
      groups.set(key,[...(groups.get(key)??[]),item]);
    }
    for(const [,group] of [...groups].sort(([a],[b])=>a.localeCompare(b))){
      const org=group[0].organizationId;
      const id=randomUUID();
      await client.query("INSERT INTO trade_orders(id,buyer_id,organization_id,buyer_name,recipient_snapshot,vehicle_snapshot,context_mode,branch_id,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'submitted')",[id,user.id,org,user.name,{storeName:group[0].storeName,city:group[0].city,branch:group[0].branch},group[0].vehicle ?? null,group[0].vehicle ? 'vehicle' : 'general',group[0].branchId]);
      await addQuote(client,id,1,user,group);
      await event(client,id,user,'submitted',1);
      ids.push(id);
    }
    await client.query('INSERT INTO checkout_requests(buyer_id,idempotency_key,cart_version,order_ids) VALUES($1,$2,$3,$4)', [user.id, input.idempotencyKey, currentVersion, JSON.stringify(ids)]);
    await client.query('DELETE FROM cart_items WHERE buyer_id=$1', [user.id]);
    await bumpCart(client, user.id);
    const orders = [];
    for (const id of ids) orders.push(await orderView(client, await getOrder(client, id, user, true)));
    return { orders, replayed: false };
  }
  if(method==='GET'&&path.length===4&&path[2]==='products'){
    if(params.size)throw new TradingError('INVALID_INPUT',422);
    const row=await getOrder(client,path[1],user);
    const belongs=(await client.query(`SELECT 1 FROM order_quotes WHERE order_id=$1 AND EXISTS(SELECT 1 FROM jsonb_array_elements(items) item WHERE item->>'offerId'=$2)`,[row.id,path[3]])).rowCount;
    if(!belongs)throw new TradingError('OFFER_UNAVAILABLE',404);
    return {product:await readConversationProduct(client,path[3],row.organization_id,row.branch_id)};
  }
  if (path.length < 2 || path.length > 3) throw new TradingError('NOT_FOUND', 404);
  const row = await getOrder(client, path[1], user, true);
  if (method === 'GET' && path.length === 2) return { order: await orderView(client, row) };
  if (method !== 'POST' || path.length !== 3) throw new TradingError('NOT_FOUND', 404);
  version(input.expectedVersion, row.current_version);
  const action = path[2];
  let newStatus: string;
  let nextVersion = row.current_version as number;
  let reason: string | null = null;
  if (['quote', 'confirm', 'reject'].includes(action)) {
    await requireDocumentBranch(client,user,row.branch_id,'seller.orders',true);
    if(action==='quote')await requireDocumentBranch(client,user,row.branch_id,'price.edit',true);
    if (!['owner', 'staff'].includes(user.role) || user.organizationId !== row.organization_id) throw new TradingError('FORBIDDEN', 403);
    const organization = (await client.query('SELECT restricted FROM organizations WHERE id=$1 FOR SHARE', [user.organizationId])).rows[0];
    if (!organization || organization.restricted) throw new TradingError('STORE_RESTRICTED', 403);
    if (!['submitted', 'awaiting_customer'].includes(row.status) && !(action==='reject'&&row.status==='confirmed')) throw new TradingError('ORDER_STATE_CONFLICT', 409);
    if(action==='reject'&&(await client.query("SELECT 1 FROM seller_fulfillments WHERE order_id=$1 AND status='completed'",[row.id])).rowCount)throw new TradingError('ORDER_STATE_CONFLICT',409);
    if (action === 'quote') {
      onlyKeys(input, ['expectedVersion', 'items','fitmentConfirmed']);
      if((row.vehicle_snapshot || row.workshop_context?.vehicleId) && input.fitmentConfirmed!==true) throw new TradingError('QUOTE_FITMENT_ACK_REQUIRED',422);
      const previous = (await client.query('SELECT items FROM order_quotes WHERE order_id=$1 AND version=$2', [row.id, row.current_version])).rows[0].items as CartItem[];
      if (!Array.isArray(input.items) || input.items.length !== previous.length) throw new TradingError('INVALID_QUOTE', 422);
      const supplied = new Map<string, { quantity: number; price: string }>();
      for (const raw of input.items) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new TradingError('INVALID_QUOTE', 422);
        const item = raw as Record<string, unknown>;
        onlyKeys(item, ['offerId', 'quantity', 'price']);
        if (typeof item.offerId !== 'string' || supplied.has(item.offerId) || !previous.some(p => p.offerId === item.offerId)) throw new TradingError('INVALID_QUOTE', 422);
        moneyToHalalas(item.price);
        if (typeof item.quantity !== 'number' || !Number.isInteger(item.quantity) || item.quantity < 0 || item.quantity > 999) throw new TradingError('INVALID_QUANTITY', 422);
        const oldLine = previous.find(p => p.offerId === item.offerId)!;
        if(item.quantity>0)minimumPurchase(oldLine,item.quantity);
        // A zero line remains visible as unavailable, retaining its quoted identity and price.
        if (item.quantity === 0 && item.price !== oldLine.price) throw new TradingError('INVALID_QUOTE', 422);
        supplied.set(item.offerId, { quantity: item.quantity, price: item.price as string });
      }
      const updated = previous.map(item => ({ ...item, ...supplied.get(item.offerId)! }));
      if (updated.every(item => item.quantity === 0)) throw new TradingError('EMPTY_QUOTE', 422);
      if (updated.every((item, index) => item.price === previous[index].price && item.quantity === previous[index].quantity)) throw new TradingError('QUOTE_UNCHANGED', 422);
      nextVersion++;
      if(row.vehicle_snapshot) for(const item of updated){if(item.quantity>0)item.quoteFitmentConfirmation={quoteVersion:nextVersion,authorId:user.id,authorName:user.name,checkedAt:new Date().toISOString(),price:item.price,vehicleId:item.vehicle!.id,vehicleVersion:item.vehicle!.version};}
      await addQuote(client, row.id, nextVersion, user, updated);
      newStatus = 'awaiting_customer';
    } else if (action === 'confirm') {
      onlyKeys(input, ['expectedVersion','fitmentConfirmed']);
      if((row.vehicle_snapshot || row.workshop_context?.vehicleId) && input.fitmentConfirmed!==true) throw new TradingError('QUOTE_FITMENT_ACK_REQUIRED',422);
      if (row.status !== 'submitted') throw new TradingError('CUSTOMER_ACCEPTANCE_REQUIRED', 409);
      newStatus = 'confirmed';
    } else {
      onlyKeys(input, ['expectedVersion', 'reason']);
      reason = reasonText(input.reason, true);
      newStatus = 'rejected';
    }
  } else if (action === 'accept' || action === 'cancel') {
    buyer(user);
    if (user.workspace.kind==='workshop'?row.buyer_organization_id!==user.workspace.organizationId:row.buyer_id!==user.id||row.buyer_organization_id!==null) throw new TradingError('FORBIDDEN', 403);
    if (action === 'accept') {
      onlyKeys(input, ['expectedVersion']);
      if (row.status !== 'awaiting_customer') throw new TradingError('ORDER_STATE_CONFLICT', 409);
      const organization = (await client.query('SELECT restricted FROM organizations WHERE id=$1 FOR SHARE', [row.organization_id])).rows[0];
      if (!organization || organization.restricted) throw new TradingError('STORE_RESTRICTED', 403);
      newStatus = 'confirmed';
    } else {
      onlyKeys(input, ['expectedVersion', 'reason']);
      if (row.status === 'confirmed') throw new TradingError('CONFIRMED_CANCELLATION_UNAVAILABLE', 409);
      if (!['submitted', 'awaiting_customer'].includes(row.status)) throw new TradingError('ORDER_STATE_CONFLICT', 409);
      reason = reasonText(input.reason);
      newStatus = 'cancelled';
    }
  } else throw new TradingError('NOT_FOUND', 404);
  await client.query('UPDATE trade_orders SET status=$1,current_version=$2,updated_at=now() WHERE id=$3', [newStatus, nextVersion, row.id]);
  await event(client, row.id, user, ({ quote: 'quoted', confirm: 'confirmed', reject: 'rejected', accept: 'accepted', cancel: 'cancelled' } as Record<string, string>)[action], nextVersion, reason);
  return { order: await orderView(client, await getOrder(client, row.id, user)) };
}

/** Organizational procurement shares the existing quote, confirmation, cancellation and seller queue. */
export async function createWorkshopOrder(client:PoolClient,user:DemoUser,input:{offerId:string;quantity:number;reviewedPrice:string;availabilityAcknowledged:boolean;context:Record<string,unknown>;branchId:string}){
 if(!hasOrderVin(input.context.vin))throw new TradingError('ORDER_VIN_REQUIRED',422);
 const fresh=await offer(client,input.offerId);const count=quantity(input.quantity);minimumPurchase(fresh,count);available(fresh,count,input.availabilityAcknowledged);
 if(fresh.price!==input.reviewedPrice)throw new TradingError('OFFER_CHANGED',409);
 const item:CartItem={...fresh,...generalContext(),lineId:randomUUID(),quantity:count,availabilityAcknowledged:input.availabilityAcknowledged};
 const id=randomUUID();
 await client.query("INSERT INTO trade_orders(id,buyer_id,buyer_organization_id,buyer_branch_id,organization_id,buyer_name,recipient_snapshot,context_mode,branch_id,status,workshop_context) VALUES($1,$2,$3,$4,$5,$6,$7,'general',$8,'submitted',$9)",[id,user.id,user.workspace.organizationId,input.branchId,fresh.organizationId,user.workspace.name,{storeName:fresh.storeName,city:fresh.city,branch:fresh.branch},fresh.branchId,input.context]);
 await addQuote(client,id,1,user,[item]);await event(client,id,user,'submitted',1);return orderView(client,await getOrder(client,id,user));
}
