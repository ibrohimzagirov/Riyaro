import {selectionUnreadSql} from './selection-unread';
import {hasOrderVin} from './purchase-policy';
import {availableStockSql,availableStockStatusSql,reservationDayEnd} from './reservation-stock';
import {purchasingTerms,searchQuantity,pricePage,comparePurchasePrices,PriceOrderError} from './price-order';
import {publicBranchSql,samePublicBranch,type PublicBranch} from './public-branch';
import {documentBranchIds,requireDocumentBranch} from './document-branch';
import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { pool } from './db';
import {offerComparison,hasUnchangedFixtureIdentity,priceColumnsSql,type OfferPurchaseMetadata} from './offer-purchase';
import { matchesPartSearch,normalizeSearch } from './search';
import { historyPage, historyTimestamp } from './history-pagination';
import type { DemoUser } from './server';
import { demoFitmentMap, demoVehicleScenarios, resolveDemoVin, vehicleProvider } from './vin-provider';
import type { FitmentEvidence, FitmentRequest, FitmentRequestEvent, FitmentResult, OfferBinding, Vehicle, VehicleDetails, VehicleResolution, VehicleSnapshot } from './vehicle-types';
export type { FitmentEvidence, FitmentResult, VehicleSnapshot } from './vehicle-types';

export class VehicleError extends Error {
  constructor(public code: string, public status = 400, public details?: unknown) { super(code); }
}
export function normalizeVin(value: unknown): { original: string; normalized: string } {
  if (typeof value !== 'string' || value.length > 100) throw new VehicleError('INVALID_VIN', 422);
  const normalized = value.trim().toUpperCase();
  // Market-neutral syntax only. Never substitute I/O/Q or impose a global checksum.
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(normalized)) throw new VehicleError('INVALID_VIN', 422);
  return { original: value, normalized };
}
function keys(input: Record<string, unknown>, allowed: string[]) {
  if (Object.keys(input).some(key => !allowed.includes(key))) throw new VehicleError('INVALID_INPUT', 422);
}
function text(value: unknown, max: number, code = 'INVALID_INPUT', required = false): string | null {
  if (value === undefined || value === null) { if (required) throw new VehicleError(code, 422); return null; }
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) || (required && !value.trim())) throw new VehicleError(code, 422);
  return value.trim() || null;
}
function checkVersion(value: unknown, current: number) {
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw new VehicleError('INVALID_VERSION', 422);
  if (value !== current) throw new VehicleError('VERSION_CONFLICT', 409, { currentVersion: current });
}
function cityValue(value: unknown, optional = false): string | null {
  if (optional && (value === null || value === undefined || value === '')) return null;
  if (!['Riyadh', 'Jeddah', 'Dammam'].includes(value as string)) throw new VehicleError('CITY_REQUIRED', 422);
  return value as string;
}
function buyer(user: DemoUser) {
  if (!['buyer', 'owner', 'staff'].includes(user.role)) throw new VehicleError('FORBIDDEN', 403);
}
function iso(value: unknown) { return new Date(value as string).toISOString(); }
function vehicleView(row: Record<string, unknown>): Vehicle {
  return { id: row.id as string, version: row.version as number, nickname: row.nickname as string,
    vin: row.vin_normalized as string, vinOriginal: row.vin_original as string, vinLast4: (row.vin_normalized as string).slice(-4),
    details: row.details as VehicleDetails, resolution: row.resolution as VehicleResolution, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at) };
}
function snapshot(vehicle: Vehicle): VehicleSnapshot {
  return { id: vehicle.id, version: vehicle.version, nickname: vehicle.nickname, vin: vehicle.vin, vinLast4: vehicle.vinLast4, details: vehicle.details, resolution: vehicle.resolution };
}
/** Requires a surrounding transaction; locks the owned current vehicle against editing/deletion. */
export async function getVehicleSnapshot(client: PoolClient, userId: string, vehicleId: unknown, expectedVersion: unknown): Promise<VehicleSnapshot> {
  if (typeof vehicleId !== 'string' || vehicleId.length > 100) throw new VehicleError('VEHICLE_REQUIRED', 422);
  const row = (await client.query('SELECT * FROM vehicles WHERE id=$1 AND owner_id=$2 AND deleted_at IS NULL FOR SHARE', [vehicleId, userId])).rows[0];
  if (!row) throw new VehicleError('VEHICLE_NOT_FOUND', 404);
  checkVersion(expectedVersion, row.version);
  return snapshot(vehicleView(row));
}
const detailFields = ['make', 'model', 'year', 'engine', 'body', 'transmission', 'trim'] as const;
function withManual(source: VehicleResolution, input: unknown, sourceFields?: unknown, previous?: VehicleResolution): VehicleResolution {
  if (input !== undefined && (!input || typeof input !== 'object' || Array.isArray(input))) throw new VehicleError('INVALID_VEHICLE_DETAILS', 422);
  const supplied = (input ?? {}) as Record<string, unknown>;
  keys(supplied, [...detailFields]);
  if (sourceFields !== undefined && (!Array.isArray(sourceFields) || sourceFields.length > detailFields.length || sourceFields.some(field => !detailFields.includes(field)))) throw new VehicleError('INVALID_VEHICLE_DETAILS', 422);
  const restored = new Set((sourceFields ?? []) as (keyof VehicleDetails)[]);
  if (Object.keys(supplied).some(field => restored.has(field as keyof VehicleDetails))) throw new VehicleError('INVALID_VEHICLE_DETAILS', 422);
  const raw: Record<string, unknown> = {};
  // Preserve independent overrides on partial updates, including an explicit unknown value.
  if (previous) for (const field of detailFields) {
    if (restored.has(field)) continue;
    if (previous.fieldSources[field] === 'manual') raw[field] = previous.details[field] ?? null;
    if (previous.fieldSources[field] === 'manual_unknown') raw[field] = null;
  }
  Object.assign(raw, supplied);
  const details = { ...source.details };
  const fieldSources = { ...source.fieldSources };
  let changed = false;
  for (const [key, value] of Object.entries(raw)) {
    const field = key as keyof VehicleDetails;
    if (value === null) {
      delete details[field]; fieldSources[field] = 'manual_unknown'; changed = true; continue;
    }
    if (field === 'year') {
      if (!Number.isInteger(value) || (value as number) < 1886 || (value as number) > new Date().getUTCFullYear() + 2) throw new VehicleError('INVALID_VEHICLE_DETAILS', 422);
      if (details.year !== value) changed = true;
      details.year = value as number;
    } else {
      const entry = text(value, 100, 'INVALID_VEHICLE_DETAILS', true)!;
      if (details[field] !== entry) changed = true;
      details[field] = entry;
    }
    fieldSources[field] = 'manual';
  }
  return { ...source, details, fieldSources,
    ...(changed && source.status === 'resolved' ? { status: 'ambiguous' as const, configurationId: null, reason: 'MANUAL_DETAILS_REQUIRE_VERIFICATION' } : {}) };
}
async function garageLock(client: PoolClient, userId: string) {
  await client.query('INSERT INTO vehicle_contexts(owner_id) VALUES($1) ON CONFLICT DO NOTHING', [userId]);
  return (await client.query('SELECT vehicle_id,city FROM vehicle_contexts WHERE owner_id=$1 FOR UPDATE', [userId])).rows[0];
}
const offerSelect = `SELECT f.id, f.organization_id AS "organizationId", o.name AS "storeName", b.city,f.branch_id AS "branchId",${publicBranchSql} AS branch,
  f.photos,f.description,f.part_number AS "partNumber",f.brand,f.name,f.category,f.price::text,f.currency,f.vat_included AS "vatIncluded",${priceColumnsSql},
  ${availableStockSql} AS quantity,${availableStockStatusSql} AS "stockStatus",f.checked_at AS "checkedAt",f.source_revision AS "sourceRevision",
  f.source_updated_at AS "sourceUpdatedAt" FROM offers f JOIN organizations o ON o.id=f.organization_id JOIN organization_branches b ON b.id=f.branch_id AND b.organization_id=f.organization_id`;
type OfferRow = OfferPurchaseMetadata & {
  id: string; organizationId: string; branchId:string;branch:PublicBranch; storeName: { ar: string; en: string; ru: string }; city: string;
  partNumber: string; brand: string; name: { ar: string; en: string; ru: string }; category: string;
  price: string|null; currency: string; vatIncluded: boolean; quantity: number | null; stockStatus: string;
  sourceRevision: number; sourceUpdatedAt: string; checkedAt: string;
};
function offerView(row: OfferRow) {
  return { ...row, checkedAt: iso(row.checkedAt), sourceUpdatedAt: iso(row.sourceUpdatedAt), comparisonIdentity: offerComparison(row) };
}
async function offerById(client: PoolClient, offerId: string,allowClosing=false): Promise<OfferRow> {
  const row = (await client.query(offerSelect + ' WHERE f.id=$1 AND f.published=true AND f.is_fixture=true AND o.restricted=false AND o.public_listing=true AND (b.status=\'active\' OR ($2::boolean AND b.status=\'closing\')) FOR SHARE OF f,o,b', [offerId,allowClosing])).rows[0];
  if (!row) throw new VehicleError('OFFER_UNAVAILABLE', 409, { offerId });
  return row;
}
function binding(row: OfferRow): OfferBinding {
  return { offerId: row.id, organizationId: row.organizationId, branchId:row.branchId,branch:row.branch,partNumber: row.partNumber, brand: row.brand, category: row.category,
    comparisonIdentity: offerComparison(row), price: row.price, currency: row.currency, vatIncluded: row.vatIncluded,salePackQuantity:row.salePackQuantity,minimumSalePacks:row.minimumSalePacks,partKind:row.partKind,
    sourceRevision: row.sourceRevision, sourceUpdatedAt: iso(row.sourceUpdatedAt), stockStatus: row.stockStatus, availableQuantity: row.quantity, checkedAt: iso(row.checkedAt) };
}
function sameBinding(a: OfferBinding, b: OfferBinding) {
  return samePublicBranch(a.branch,b.branch) && a.offerId === b.offerId && a.organizationId === b.organizationId && a.partNumber === b.partNumber && a.brand === b.brand && a.category === b.category &&
    (a.salePackQuantity??1)===(b.salePackQuantity??1) && (a.minimumSalePacks??1)===(b.minimumSalePacks??1) && (a.partKind??'unspecified')===(b.partKind??'unspecified') && a.price === b.price && a.currency === b.currency && a.vatIncluded === b.vatIncluded && a.sourceRevision === b.sourceRevision && a.sourceUpdatedAt === b.sourceUpdatedAt &&
    (a.comparisonIdentity === null && b.comparisonIdentity === null || !!a.comparisonIdentity && !!b.comparisonIdentity && a.comparisonIdentity.condition === b.comparisonIdentity.condition && a.comparisonIdentity.saleUnit === b.comparisonIdentity.saleUnit && a.comparisonIdentity.packQuantity === b.comparisonIdentity.packQuantity && a.comparisonIdentity.variant === b.comparisonIdentity.variant);
}
/** Authoritative, user-scoped evidence. No VIN leaves this process. */
export async function getFitmentEvidence(client: PoolClient, userId: string, vehicle: VehicleSnapshot, offerId: string,allowClosing=false): Promise<FitmentResult> {
  // Validate supplied snapshots too: callers cannot borrow another buyer's configuration.
  const owned = await getVehicleSnapshot(client, userId, vehicle.id, vehicle.version);
  if (owned.vin !== vehicle.vin || owned.resolution.configurationId !== vehicle.resolution.configurationId || JSON.stringify(owned.details) !== JSON.stringify(vehicle.details)) throw new VehicleError('VEHICLE_CONTEXT_CHANGED', 409);
  const currentRow=await offerById(client,offerId,allowClosing);
  const current = binding(currentRow);
  const evidence: FitmentEvidence[] = [];
  const mapping = owned.resolution.configurationId && owned.resolution.status === 'resolved' ? demoFitmentMap[owned.resolution.configurationId] : undefined;
  // Source revision and fixture identity must still equal the explicitly mapped dataset.
  if (mapping && current.sourceRevision === 1 && hasUnchangedFixtureIdentity(currentRow)) {
    const verdict = mapping.compatible.includes(offerId) ? 'compatible' : mapping.incompatible.includes(offerId) ? 'incompatible' : null;
    if (verdict) evidence.push({ id: `${vehicleProvider.id}:${owned.resolution.configurationId}:${offerId}`, kind: 'demo_source', verdict,
      vehicleId: owned.id, vehicleVersion: owned.version, configurationId: owned.resolution.configurationId,
      sourceId: vehicleProvider.id, sourceName: vehicleProvider.name, dataVersion: vehicleProvider.dataVersion,
      checkedAt: owned.resolution.checkedAt, offer: current, reason: 'EXPLICIT_SYNTHETIC_CONFIGURATION_OFFER_MAPPING', demo: true });
  }
  // Lock request identities first, including general requests whose exact offer is only in a reply.
  // A joined locking read can wait for a seller update, then lose that row when PostgreSQL
  // rechecks the old event against the new request version. A second READ COMMITTED statement
  // sees the committed latest event after the wait, while these locks prevent another reply.
  const requestIds = (await client.query(`SELECT id FROM fitment_requests
    WHERE buyer_id=$1 AND vehicle_id=$2 AND vehicle_version=$3 AND organization_id=$4 AND branch_id=$5
    ORDER BY id FOR SHARE`, [userId, owned.id, owned.version, current.organizationId,current.branchId])).rows.map(row => row.id as string);
  const replies = requestIds.length ? (await client.query(`SELECT e.evidence,e.decision,e.offer_binding,e.valid_until,r.linked_order_id FROM fitment_requests r
    JOIN fitment_request_events e ON e.request_id=r.id AND e.version=r.version
    WHERE r.id=ANY($1::text[]) AND (r.offer_id=$2 OR e.offer_binding->>'offerId'=$2)
    AND e.decision<>'submitted'`, [requestIds, offerId])).rows : [];
  let unresolved = false;
  for (const reply of replies) {
    const item = reply.evidence as FitmentEvidence | null;
    const valid = reply.decision === 'confirmed' && reply.valid_until && new Date(reply.valid_until).getTime() > Date.now() && item && sameBinding(item.offer, current);
    // Converted requests are immutable history after their exact approval expires or becomes stale.
    // Still-live converted approvals remain useful; active withdrawals/conflicts must keep blocking.
    if (!valid) { if (!reply.linked_order_id) unresolved = true; continue; }
    evidence.push(item!);
  }
  const positive = evidence.some(e => e.verdict === 'compatible');
  const negative = evidence.some(e => e.verdict === 'incompatible');
  if (unresolved || (positive && negative)) return { status: 'needs_check', evidence, reason: unresolved ? 'SELLER_RECHECK_REQUIRED' : 'CONFLICTING_EVIDENCE' };
  if (negative) return { status: 'incompatible', evidence, reason: 'SOURCE_EXCLUDES_CONFIGURATION' };
  if (evidence.some(e => e.kind === 'seller' && e.verdict === 'compatible')) return { status: 'seller_confirmed', evidence, reason: 'EXACT_OFFER_CONFIRMED_BY_STORE' };
  if (positive) return { status: 'source_confirmed', evidence, reason: 'DEMO_MAPPING_ONLY' };
  return { status: 'needs_check', evidence, reason: owned.resolution.status === 'unavailable' ? 'SOURCE_UNAVAILABLE' : 'NO_EXACT_FITMENT_EVIDENCE' };
}
async function requestView(client: PoolClient, row: Record<string, unknown>): Promise<FitmentRequest> {
  const history: FitmentRequestEvent[] = (await client.query(`SELECT id::text,version,decision,actor_id AS "actorId",actor_name AS "actorName",actor_role AS "actorRole",message,
    offer_binding AS offer,evidence,valid_until AS "validUntil",created_at AS "createdAt" FROM fitment_request_events WHERE request_id=$1 ORDER BY version`, [row.id])).rows.map(e => ({ ...e, validUntil: e.validUntil ? iso(e.validUntil) : null, createdAt: iso(e.createdAt) }));
  const chat=(await client.query('SELECT text,created_at AS "createdAt" FROM selection_messages WHERE request_id=$1 ORDER BY id DESC LIMIT 1',[row.id])).rows[0];
  const hold=(await client.query("SELECT *,expires_at>statement_timestamp() AS active FROM selection_reservations WHERE request_id=$1 AND (request_version=$2 OR (cancelled_at IS NOT NULL AND $3='unavailable'))",[row.id,row.version,row.status])).rows[0];
  return { reservation:hold?{offerId:hold.offer_id,quantity:hold.quantity,salePacks:hold.sale_packs,expiresAt:iso(hold.expires_at),status:hold.cancelled_at?'cancelled':hold.active?'active':'expired'}:null,requestedQuantity:(row.requested_quantity??null) as number|null,chatLatest:chat?{text:chat.text,createdAt:iso(chat.createdAt)}:null,id: row.id as string, buyerId: row.buyer_id as string, buyerName: row.buyer_name as string, organizationId: row.organization_id as string,
    branchId:row.branch_id as string,branch:(row.recipient_snapshot as {branch?:PublicBranch}).branch??null,storeName: (row.recipient_snapshot as { storeName: FitmentRequest['storeName'] }).storeName, city: row.city as string,
    vehicle: (row.vehicle_snapshot ?? null) as VehicleSnapshot | null, contextMode: row.vehicle_snapshot ? 'vehicle' : 'general', linkedOrderId: (row.linked_order_id ?? null) as string | null, offerId: row.offer_id as string | null, query: row.query as string | null,
    category: row.category as string | null, message: row.message as string | null, status: row.status as FitmentRequest['status'],
    version: row.version as number, history, createdAt: iso(row.created_at), updatedAt: iso(row.updated_at), demo: true };
}
async function readRequest(client: PoolClient, id: string, user: DemoUser, lock = false) {
  const org = ['owner', 'staff'].includes(user.role) ? user.organizationId : null;
  const row = (await client.query(`SELECT * FROM fitment_requests WHERE id=$1 AND (buyer_id=$2 OR organization_id=$3) ${lock ? 'FOR UPDATE' : 'FOR SHARE'}`, [id, user.id, org])).rows[0];
  if (!row) throw new VehicleError('FITMENT_REQUEST_NOT_FOUND', 404);
  if(user.workspace.kind==='store')await requireDocumentBranch(client,user,row.branch_id,'seller.orders');
  return row;
}
async function addEvent(client: PoolClient, id: string, eventVersion: number, decision: string, user: DemoUser, message: string | null, offer: OfferBinding | null, evidence: FitmentEvidence | null, validUntil: string | null = null) {
  await client.query(`INSERT INTO fitment_request_events(request_id,version,decision,actor_id,actor_name,actor_role,message,offer_binding,evidence,valid_until)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`, [id, eventVersion, decision, user.id, user.name, user.role, message, offer, evidence, validUntil]);
}
async function searchOffers(client: PoolClient, input: Record<string, unknown>, user: DemoUser | null) {
  keys(input, ['vehicleId', 'vehicleVersion', 'city', 'query', 'category', 'brand', 'stockOnly','requestedQuantity','condition','partKind','limit','cursor','offerId','savedParts']);
  const hasVehicle = input.vehicleId !== null && input.vehicleId !== undefined && input.vehicleId !== '';
  let vehicle: VehicleSnapshot | null = null;
  if (hasVehicle) {
    if (!user) throw new VehicleError('AUTH_REQUIRED', 401);
    buyer(user); vehicle = await getVehicleSnapshot(client, user.id, input.vehicleId, input.vehicleVersion);
  } else if (input.vehicleVersion !== undefined && input.vehicleVersion !== null) throw new VehicleError('VEHICLE_REQUIRED', 422);
  const city = cityValue(input.city, true);
  const query = text(input.query, 200) ?? '';
  const category = text(input.category, 60) ?? '';
  const brand = text(input.brand, 100) ?? '';
  const requestedQuantity=searchQuantity(input.requestedQuantity);
  const offerId=text(input.offerId,100);
  if(input.offerId!==undefined&&!offerId)throw new VehicleError('INVALID_OFFER',422);
  let savedParts:Set<string>|null=null;
  if(input.savedParts!==undefined){
    if(!Array.isArray(input.savedParts)||input.savedParts.length>500)throw new VehicleError('INVALID_INPUT',422);
    savedParts=new Set(input.savedParts.map(raw=>{
      if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new VehicleError('INVALID_INPUT',422);
      const part=raw as Record<string,unknown>;keys(part,['brand','partNumber']);
      return JSON.stringify([normalizeSearch(text(part.brand,100,'INVALID_INPUT',true)!),normalizeSearch(text(part.partNumber,100,'INVALID_INPUT',true)!)]);
    }));
  }
  const condition=input.condition===undefined||input.condition===null||input.condition===''?null:input.condition;
  if(condition!==null&&!['new','used','remanufactured'].includes(String(condition)))throw new VehicleError('INVALID_CONDITION',422);
  const partKind=input.partKind===undefined||input.partKind===null||input.partKind===''?null:input.partKind;
  if(partKind!==null&&!['original','analog','unspecified'].includes(String(partKind)))throw new VehicleError('INVALID_PART_KIND',422);
  if (input.stockOnly !== undefined && typeof input.stockOnly !== 'boolean') throw new VehicleError('INVALID_INPUT', 422);
  const candidates: OfferRow[] = (await client.query(offerSelect + ` WHERE f.published=true AND f.is_fixture=true AND o.restricted=false AND o.public_listing=true AND b.status='active' AND ($1::text IS NULL OR b.city=$1)
    AND ($2='' OR f.category=$2) AND ($3='' OR f.brand=$3) AND ($4=false OR (${availableStockStatusSql})='in_stock') AND ($5::text IS NULL OR f.id=$5) ORDER BY f.id FOR SHARE OF f,o,b`, [city, category, brand, input.stockOnly === true,offerId])).rows;
  const offers = []; const unknownOffers = [];const taxUnspecifiedOffers=[];
  for (const row of candidates) {
    if (!matchesPartSearch(row, query)) continue;
    if(savedParts&&!savedParts.has(JSON.stringify([normalizeSearch(row.brand),normalizeSearch(row.partNumber)])))continue;
    const view=offerView(row);
    if(condition&&(row.itemCondition??view.comparisonIdentity?.condition)!==condition||partKind&&row.partKind!==partKind)continue;
    const purchaseTerms=purchasingTerms(row.price,requestedQuantity,row.salePackQuantity,row.minimumSalePacks);if(!purchaseTerms)continue;
    // An in-stock listing must have enough sale packs for the requested purchasing volume.
    if(row.stockStatus==='in_stock'&&(row.quantity===null||row.quantity<purchaseTerms.salePacks))continue;
    const fitment: FitmentResult = vehicle ? await getFitmentEvidence(client, user!.id, vehicle, row.id) : { status: 'not_checked', evidence: [], reason: 'NO_VEHICLE_SELECTED' };
    const item = { ...view, fitment,purchaseTerms };
    if (!vehicle || fitment.status === 'source_confirmed' || fitment.status === 'seller_confirmed') {
      if(purchaseTerms.priceState==='known'&&row.vatIncluded!==true)taxUnspecifiedOffers.push(item);else offers.push(item);
    }
    else if (fitment.status === 'needs_check') unknownOffers.push(item);
  }
  const storesForCheck = (await client.query(`SELECT o.id,o.name,b.city,b.id AS "branchId",b.name AS "branchName",${publicBranchSql} AS branch FROM organizations o JOIN organization_branches b ON b.organization_id=o.id WHERE o.restricted=false AND o.public_listing=true AND b.status='active' AND EXISTS(SELECT 1 FROM offers available WHERE available.organization_id=o.id AND available.branch_id=b.id AND available.published AND available.is_fixture) AND ($1::text IS NULL OR b.city=$1) ORDER BY o.id,b.id FOR SHARE OF o,b`, [city])).rows;
  const scope={account:user?.id??null,vehicleId:vehicle?.id??null,vehicleVersion:vehicle?.version??null,city,query,category,brand,condition,partKind,requestedQuantity,offerId,savedParts:savedParts?[...savedParts].sort():null,stockOnly:input.stockOnly===true};
  const page=pricePage(offers,scope,input);
  return { vehicleId: vehicle?.id ?? null, vehicleVersion: vehicle?.version ?? null, city, resolution: vehicle?.resolution ?? null,requestedQuantity,
    status: !vehicle ? 'general' : vehicle.resolution.status === 'resolved' ? 'ready' : vehicle.resolution.status,...page,
    unknownOffers:unknownOffers.sort(comparePurchasePrices),taxUnspecifiedOffers:taxUnspecifiedOffers.sort(comparePurchasePrices),storesForCheck,provider:vehicleProvider };
}
function proposalDeadline(input: unknown): string {
  if (input === undefined || input === null) return new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  if (typeof input !== 'string') throw new VehicleError('INVALID_VALID_UNTIL', 422);
  const value = Date.parse(input); const remaining = value - Date.now();
  if (!Number.isFinite(value) || remaining < 60_000 || remaining > 30 * 24 * 60 * 60 * 1000) throw new VehicleError('INVALID_VALID_UNTIL', 422);
  return new Date(value).toISOString();
}
type Dependencies = { body: (request: Request) => Promise<Record<string, unknown>>; currentUser: (request: Request, client: PoolClient, lock: boolean) => Promise<DemoUser | null> };
/** Only called after the local-demo/same-origin gate. Identity and role are reread under lock. */
export async function vehicleRoute(request: Request, path: string[], deps: Dependencies): Promise<unknown> {
  const input = request.method === 'GET' ? {} : await deps.body(request);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await deps.currentUser(request, client, true);
    let result: unknown;
    if (request.method === 'POST' && path.length === 2 && path[0] === 'fitment' && path[1] === 'search') result = await searchOffers(client, input, user);
    else {
      if (!user) throw new VehicleError('AUTH_REQUIRED', 401);
      buyer(user);
      result = await dispatch(client, request.method, path, input, user, new URL(request.url).searchParams);
    }
    await client.query('COMMIT');
    return result;
  } catch (error) { await client.query('ROLLBACK'); if(error instanceof PriceOrderError)throw new VehicleError(error.code,error.status);throw error; }
  finally { client.release(); }
}
async function dispatch(client: PoolClient, method: string, path: string[], input: Record<string, unknown>, user: DemoUser, params: URLSearchParams): Promise<unknown> {
  const context = params.get('context');
  if (path[0] === 'vehicles') {
    if (path.length === 2 && path[1] === 'resolve' && method === 'POST') {
      keys(input, ['vin']); return { resolution: resolveDemoVin(normalizeVin(input.vin).normalized) };
    }
    const active = await garageLock(client, user.id);
    if (path.length === 1 && method === 'GET') {
      const vehicles = (await client.query('SELECT * FROM vehicles WHERE owner_id=$1 AND deleted_at IS NULL ORDER BY created_at,id', [user.id])).rows.map(vehicleView);
      return { vehicles, activeVehicleId: active.vehicle_id, city: active.city, provider: vehicleProvider, demoScenarios: demoVehicleScenarios };
    }
    if (path.length === 1 && method === 'POST') {
      keys(input, ['vin', 'nickname', 'manualDetails']);
      const vin = normalizeVin(input.vin);
      const existing = (await client.query('SELECT id FROM vehicles WHERE owner_id=$1 AND vin_normalized=$2 AND deleted_at IS NULL', [user.id, vin.normalized])).rows[0];
      if (existing) throw new VehicleError('VEHICLE_EXISTS', 409, { vehicleId: existing.id });
      const nickname = text(input.nickname, 80, 'INVALID_NICKNAME', true)!;
      const resolution = withManual(resolveDemoVin(vin.normalized), input.manualDetails);
      const row = (await client.query(`INSERT INTO vehicles(id,owner_id,vin_original,vin_normalized,nickname,details,resolution)
        VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [randomUUID(), user.id, vin.original, vin.normalized, nickname, resolution.details, resolution])).rows[0];
      return { vehicle: vehicleView(row) };
    }
    if (path.length === 2 && ['GET', 'PATCH', 'DELETE'].includes(method)) {
      const row = (await client.query('SELECT * FROM vehicles WHERE id=$1 AND owner_id=$2 AND deleted_at IS NULL FOR UPDATE', [path[1], user.id])).rows[0];
      if (!row) throw new VehicleError('VEHICLE_NOT_FOUND', 404);
      if (method === 'GET') return { vehicle: vehicleView(row) };
      checkVersion(input.expectedVersion, row.version);
      if (method === 'DELETE') {
        keys(input, ['expectedVersion']);
        await client.query('UPDATE vehicles SET deleted_at=now(),updated_at=now(),version=version+1 WHERE id=$1', [row.id]);
        await client.query('UPDATE vehicle_contexts SET vehicle_id=NULL,updated_at=now() WHERE owner_id=$1 AND vehicle_id=$2', [user.id, row.id]);
        return { deleted: true };
      }
      keys(input, ['expectedVersion', 'nickname', 'vin', 'manualDetails', 'sourceFields']);
      if (Object.keys(input).length === 1) throw new VehicleError('INVALID_INPUT', 422);
      const vin = input.vin === undefined ? { original: row.vin_original, normalized: row.vin_normalized } : normalizeVin(input.vin);
      const duplicate = (await client.query('SELECT id FROM vehicles WHERE owner_id=$1 AND vin_normalized=$2 AND deleted_at IS NULL AND id<>$3', [user.id, vin.normalized, row.id])).rows[0];
      if (duplicate) throw new VehicleError('VEHICLE_EXISTS', 409, { vehicleId: duplicate.id });
      const nickname = input.nickname === undefined ? row.nickname : text(input.nickname, 80, 'INVALID_NICKNAME', true)!;
      const resolution = withManual(resolveDemoVin(vin.normalized), input.manualDetails, input.sourceFields, vin.normalized === row.vin_normalized ? row.resolution : undefined);
      const updated = (await client.query(`UPDATE vehicles SET vin_original=$1,vin_normalized=$2,nickname=$3,details=$4,resolution=$5,version=version+1,updated_at=now() WHERE id=$6 RETURNING *`, [vin.original, vin.normalized, nickname, resolution.details, resolution, row.id])).rows[0];
      return { vehicle: vehicleView(updated) };
    }
    throw new VehicleError('NOT_FOUND', 404);
  }
  if (path[0] === 'vehicle-context' && path.length === 1 && method === 'POST') {
    keys(input, ['vehicleId', 'city']);
    await garageLock(client, user.id);
    const city = cityValue(input.city, true);
    const id = input.vehicleId;
    if (id !== null) {
      if (typeof id !== 'string' || id.length > 100) throw new VehicleError('VEHICLE_REQUIRED', 422);
      if (!(await client.query('SELECT id FROM vehicles WHERE id=$1 AND owner_id=$2 AND deleted_at IS NULL FOR SHARE', [id, user.id])).rowCount) throw new VehicleError('VEHICLE_NOT_FOUND', 404);
    }
    await client.query('UPDATE vehicle_contexts SET vehicle_id=$1,city=$2,updated_at=now() WHERE owner_id=$3', [id, city, user.id]);
    return { activeVehicleId: id, city };
  }
  if (path[0] !== 'fitment') throw new VehicleError('NOT_FOUND', 404);
  if (path[1] !== 'requests') throw new VehicleError('NOT_FOUND', 404);
  if (path.length === 2 && method === 'GET') {
    if (context !== null && context !== 'buyer' && context !== 'seller') throw new VehicleError('INVALID_INPUT', 422);
    const seller = context === 'seller';
    if (seller && (!['owner', 'staff'].includes(user.role) || !user.organizationId)) throw new VehicleError('FORBIDDEN', 403);
    const branchIds=seller?await documentBranchIds(client,user,'seller.orders'):null;
    const page = historyPage(params, `fitment:${seller ? 'seller:'+user.organizationId+':'+branchIds!.join(',') : 'buyer:'+user.id}`, () => { throw new VehicleError('INVALID_PAGINATION', 422); });
    const rows = (await client.query(`SELECT *,${historyTimestamp} FROM fitment_requests WHERE ${seller ? 'organization_id' : 'buyer_id'}=$1
      AND ($5::text[] IS NULL OR branch_id=ANY($5::text[])) AND ($2::timestamptz IS NULL OR (created_at,id)<($2::timestamptz,$3::text)) ORDER BY created_at DESC,id DESC LIMIT $4 FOR SHARE`, [seller ? user.organizationId : user.id,page.at,page.id,page.limit+1,branchIds])).rows;
    const messageBranches=seller&&user.workspace.permissions.includes('seller.messages')?await documentBranchIds(client,user,'seller.messages'):[];
    const requests = [];
    for (const row of rows.slice(0,page.limit)) {
      const unread=(!seller||messageBranches.includes(row.branch_id))?(await client.query(`SELECT ${selectionUnreadSql} AS count FROM fitment_requests f LEFT JOIN selection_message_reads receipt ON receipt.request_id=f.id AND receipt.user_id=$1 AND receipt.context=$2 WHERE f.id=$3`,[user.id,seller?'seller':'buyer',row.id])).rows[0].count:0;
      requests.push({...await requestView(client,row),unreadCount:unread});
    }
    const sellerOffers = seller ? (await client.query(offerSelect + ' WHERE f.organization_id=$1 AND f.published=true AND f.is_fixture=true AND o.restricted=false AND o.public_listing=true AND b.status IN (\'active\',\'closing\') AND f.branch_id=ANY($2::text[]) ORDER BY f.id', [user.organizationId,await documentBranchIds(client,user,'seller.orders')])).rows.map(offerView).filter(row => row.comparisonIdentity !== null) : [];
    return { requests, sellerOffers, nextCursor: page.next(rows) };
  }
  if (path.length === 2 && method === 'POST') {
    keys(input, ['vehicleId', 'vehicleVersion', 'city', 'organizationId', 'branchId', 'offerId', 'query', 'category', 'message', 'idempotencyKey', 'requestedQuantity']);
    if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw new VehicleError('INVALID_IDEMPOTENCY_KEY', 422);
    await garageLock(client, user.id);
    if(input.requestedQuantity!==undefined&&(!Number.isInteger(input.requestedQuantity)||Number(input.requestedQuantity)<1||Number(input.requestedQuantity)>999))throw new VehicleError('INVALID_QUANTITY',422);
    const canonical = { ...(input.requestedQuantity===undefined?{}:{requestedQuantity:input.requestedQuantity as number}),vehicleId: text(input.vehicleId, 100, 'VEHICLE_REQUIRED'), vehicleVersion: input.vehicleVersion ?? null,
      city: cityValue(input.city, true), organizationId: text(input.organizationId, 100, 'INVALID_STORE', true),
      ...(input.branchId===undefined?{}:{branchId:text(input.branchId,100,'INVALID_BRANCH_INPUT',true)}),offerId: text(input.offerId, 100), query: text(input.query, 200), category: text(input.category, 60), message: text(input.message, 2000) };
    const hash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const prior = (await client.query('SELECT * FROM fitment_requests WHERE buyer_id=$1 AND idempotency_key=$2 FOR SHARE', [user.id, input.idempotencyKey])).rows[0];
    if (prior) {
      if (prior.payload_hash !== hash) throw new VehicleError('IDEMPOTENCY_CONFLICT', 409);
      return { request: await requestView(client, prior), replayed: true };
    }
    if (!canonical.vehicleId && canonical.vehicleVersion !== null) throw new VehicleError('VEHICLE_REQUIRED', 422);
    const vehicle = canonical.vehicleId ? await getVehicleSnapshot(client, user.id, canonical.vehicleId, canonical.vehicleVersion) : null;
    if(!hasOrderVin(vehicle?.vin))throw new VehicleError('ORDER_VIN_REQUIRED',422);
    if (!canonical.offerId && !canonical.query && !canonical.category && !canonical.message) throw new VehicleError('FITMENT_DETAILS_REQUIRED', 422);
    const org = (await client.query('SELECT id,name,city,restricted,public_listing FROM organizations WHERE id=$1 FOR SHARE', [canonical.organizationId])).rows[0];
    if (!org || org.restricted || !org.public_listing) throw new VehicleError('STORE_UNAVAILABLE', 409);

    let selected: OfferBinding | null = null;
    if (canonical.offerId) {
      selected = binding(await offerById(client, canonical.offerId));
      if (selected.organizationId !== org.id) throw new VehicleError('INVALID_OFFER', 422);
    }
    const branchId=selected?.branchId??('branchId' in canonical?canonical.branchId:null);
    const branch=(await client.query(`SELECT b.id,b.city,${publicBranchSql} AS snapshot FROM organization_branches b WHERE b.organization_id=$1 AND b.status='active' AND EXISTS(SELECT 1 FROM offers visible WHERE visible.branch_id=b.id AND visible.organization_id=b.organization_id AND visible.published AND visible.is_fixture) AND (($2::text IS NULL AND b.is_primary) OR b.id=$2) FOR SHARE`,[org.id,branchId])).rows[0];
    if(!branch)throw new VehicleError('STORE_UNAVAILABLE',409);
    if(('branchId' in canonical)&&canonical.branchId!==branch.id)throw new VehicleError('INVALID_OFFER',422);
    if(canonical.city&&canonical.city!==branch.city)throw new VehicleError('STORE_CITY_MISMATCH',422);
    const id = randomUUID();
    const row = (await client.query(`INSERT INTO fitment_requests(id,buyer_id,buyer_name,organization_id,recipient_snapshot,vehicle_id,vehicle_version,vehicle_snapshot,city,offer_id,query,category,message,idempotency_key,payload_hash,branch_id,requested_quantity)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING *`,
    [id, user.id, user.name, org.id, { storeName: org.name, city: branch.city,branch:branch.snapshot }, vehicle?.id ?? null, vehicle?.version ?? null, vehicle, branch.city, canonical.offerId, canonical.query, canonical.category, canonical.message, input.idempotencyKey, hash,branch.id,canonical.requestedQuantity??null])).rows[0];
    await addEvent(client, id, 1, 'submitted', user, canonical.message, selected, null);
    return { request: await requestView(client, row), replayed: false };
  }
  if((path.length===4||path.length===5&&path[4]==='read'&&method==='POST')&&path[3]==='messages'&&['GET','POST'].includes(method)){
    const row=await readRequest(client,path[2],user,method==='POST');
    if(context!=='buyer'&&context!=='seller')throw new VehicleError('INVALID_INPUT',422);
    const seller=context==='seller';
    if(seller){
      if(user.workspace.kind!=='store'||row.organization_id!==user.organizationId||!user.workspace.permissions.includes('seller.messages'))throw new VehicleError('FORBIDDEN',403);
      await requireDocumentBranch(client,user,row.branch_id,'seller.messages',method==='POST');
      if(method==='POST'&&path[4]!=='read'&&(await client.query('SELECT restricted FROM organizations WHERE id=$1',[user.organizationId])).rows[0]?.restricted)throw new VehicleError('STORE_RESTRICTED',403);
    }else if(user.workspace.kind!=='personal'||row.buyer_id!==user.id)throw new VehicleError('FITMENT_REQUEST_NOT_FOUND',404);
    if(path[4]==='read'){
      keys(input,['readUpTo','readVersion']);
      if(typeof input.readUpTo!=='string'||!/^\d{1,18}$/.test(input.readUpTo)||!Number.isInteger(input.readVersion)||Number(input.readVersion)<0||Number(input.readVersion)>row.version)throw new VehicleError('INVALID_INPUT',422);
      if(input.readUpTo!=='0'&&!(await client.query('SELECT 1 FROM selection_messages WHERE request_id=$1 AND id=$2',[row.id,input.readUpTo])).rowCount)throw new VehicleError('INVALID_INPUT',422);
      await client.query(`INSERT INTO selection_message_reads(request_id,user_id,context,read_up_to,read_version) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT(request_id,user_id,context) DO UPDATE SET read_up_to=GREATEST(selection_message_reads.read_up_to,EXCLUDED.read_up_to),read_version=GREATEST(selection_message_reads.read_version,EXCLUDED.read_version)`,[row.id,user.id,context,input.readUpTo,input.readVersion]);
      return {ok:true};
    }
    if(method==='POST'){
      keys(input,['message','idempotencyKey']);
      const message=text(input.message,2000,'INVALID_MESSAGE',true)!;
      const key=text(input.idempotencyKey,80,'INVALID_IDEMPOTENCY_KEY',true)!;
      if(!/^[a-zA-Z0-9_-]{8,80}$/.test(key))throw new VehicleError('INVALID_IDEMPOTENCY_KEY',422);
      const prior=(await client.query('SELECT text FROM selection_messages WHERE request_id=$1 AND sender_id=$2 AND idempotency_key=$3',[row.id,user.id,key])).rows[0];
      if(prior&&prior.text!==message)throw new VehicleError('IDEMPOTENCY_CONFLICT',409);
      if(!prior){
        await client.query('INSERT INTO selection_messages(request_id,sender_id,sender_name,sender_context,text,idempotency_key) VALUES($1,$2,$3,$4,$5,$6)',[row.id,user.id,user.name,context,message,key]);
        await client.query('UPDATE fitment_requests SET updated_at=now() WHERE id=$1',[row.id]);
      }
      return {sent:true};
    }
    const before=params.get('before');if(before&&!/^[1-9][0-9]{0,17}$/.test(before))throw new VehicleError('INVALID_PAGINATION',422);
    const rows=(await client.query('SELECT id::text,sender_name AS "senderName",sender_context AS "senderContext",text,created_at AS "createdAt" FROM selection_messages WHERE request_id=$1 AND ($2::bigint IS NULL OR id<$2::bigint) ORDER BY selection_messages.id DESC LIMIT 51',[row.id,before])).rows;
    return {request:await requestView(client,row),messages:rows.slice(0,50).reverse().map(m=>({...m,createdAt:iso(m.createdAt)})),nextBefore:rows.length>50?rows[49].id:null};
  }
  if (path.length === 3 && method === 'GET') {
    if (context !== null && context !== 'buyer' && context !== 'seller') throw new VehicleError('INVALID_INPUT', 422);
    const row = await readRequest(client, path[2], user);
    const seller = context === 'seller' || context === null && ['owner','staff'].includes(user.role);
    if (seller ? row.organization_id !== user.organizationId || !['owner','staff'].includes(user.role) : row.buyer_id !== user.id) throw new VehicleError('FITMENT_REQUEST_NOT_FOUND', 404);
    const sellerOffers = seller ? (await client.query(offerSelect + ' WHERE f.organization_id=$1 AND f.published=true AND f.is_fixture=true AND o.restricted=false AND o.public_listing=true AND b.status IN (\'active\',\'closing\') AND f.branch_id=ANY($2::text[]) ORDER BY f.id', [user.organizationId,await documentBranchIds(client,user,'seller.orders')])).rows.map(offerView).filter(offer => offer.comparisonIdentity !== null) : [];
    return { request: await requestView(client, row), sellerOffers };
  }
  if (path.length === 4 && path[3] === 'details' && method === 'POST') {
    keys(input, ['expectedVersion', 'message']);
    const row = await readRequest(client, path[2], user, true);
    if (row.buyer_id !== user.id) throw new VehicleError('FORBIDDEN',403);
    checkVersion(input.expectedVersion,row.version);
    if (row.linked_order_id) throw new VehicleError('FITMENT_REQUEST_CONVERTED',409);
    const message = text(input.message,2000,'INVALID_MESSAGE',true)!;
    const selected = (await client.query('SELECT offer_binding FROM fitment_request_events WHERE request_id=$1 AND offer_binding IS NOT NULL ORDER BY version DESC LIMIT 1',[row.id])).rows[0]?.offer_binding ?? null;
    await addEvent(client,row.id,row.version+1,'customer_reply',user,message,selected,null);
    const updated = (await client.query("UPDATE fitment_requests SET status='submitted',version=version+1,updated_at=now() WHERE id=$1 RETURNING *",[row.id])).rows[0];
    return { request: await requestView(client,updated) };
  }
  if (path.length === 4 && path[3] === 'accept' && method === 'POST') {
    keys(input, ['expectedVersion', 'idempotencyKey', 'quantity', 'availabilityAcknowledged']);
    if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey)) throw new VehicleError('INVALID_IDEMPOTENCY_KEY', 422);
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [`fitment-accept:${user.id}`]);
    const row = await readRequest(client, path[2], user, true);
    if (row.buyer_id !== user.id) throw new VehicleError('FORBIDDEN', 403);
    const canonical = { requestId: row.id, expectedVersion: input.expectedVersion, quantity: input.quantity, availabilityAcknowledged: input.availabilityAcknowledged === true };
    const hash = createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
    const prior = (await client.query('SELECT * FROM fitment_acceptances WHERE request_id=$1 OR (buyer_id=$2 AND idempotency_key=$3) ORDER BY (buyer_id=$2 AND idempotency_key=$3) DESC', [row.id, user.id, input.idempotencyKey])).rows[0];
    const trading = await import('./trading');
    if (prior) {
      if (prior.request_id !== row.id || prior.payload_hash !== hash) throw new VehicleError('IDEMPOTENCY_CONFLICT', 409);
      return { request: await requestView(client, row), order: await trading.readLinkedOrder(client, prior.order_id, user), replayed: true };
    }
    checkVersion(input.expectedVersion, row.version);
    if((await client.query('SELECT 1 FROM selection_reservations WHERE request_id=$1 AND request_version=$2',[row.id,row.version])).rowCount)throw new VehicleError('RESERVATION_PICKUP_ONLY',409);
    if (row.linked_order_id || row.status !== 'confirmed') throw new VehicleError('FITMENT_REQUEST_STATE_CONFLICT', 409);
    const latest = (await client.query('SELECT offer_binding,valid_until FROM fitment_request_events WHERE request_id=$1 AND version=$2', [row.id, row.version])).rows[0];
    if (!latest?.valid_until || new Date(latest.valid_until).getTime() <= Date.now()) throw new VehicleError('FITMENT_PROPOSAL_EXPIRED', 409);
    const selected = latest.offer_binding as OfferBinding | null;
    if (!selected) throw new VehicleError('FITMENT_CONFIRMATION_REQUIRED', 409);
    const fresh = binding(await offerById(client, selected.offerId,true));
    if (fresh.organizationId !== row.organization_id || !sameBinding(selected, fresh)) throw new VehicleError('FITMENT_PROPOSAL_CHANGED', 409);
    const car = row.vehicle_snapshot as VehicleSnapshot | null;
    const order = await trading.createSelectionOrder(client, user, row.id, selected.offerId, car, input.quantity, input.availabilityAcknowledged === true);
    await client.query('UPDATE fitment_requests SET linked_order_id=$1,updated_at=now() WHERE id=$2', [order.id, row.id]);
    await client.query('INSERT INTO fitment_acceptances(request_id,buyer_id,idempotency_key,payload_hash,order_id) VALUES($1,$2,$3,$4,$5)', [row.id, user.id, input.idempotencyKey, hash, order.id]);
    return { request: await requestView(client, { ...row, linked_order_id: order.id }), order, replayed: false };
  }
  if(path.length===4&&path[3]==='reserve'&&method==='POST'){
    keys(input,['expectedVersion','idempotencyKey','offerId']);
    if(typeof input.idempotencyKey!=='string'||!/^[a-zA-Z0-9_-]{8,80}$/.test(input.idempotencyKey))throw new VehicleError('INVALID_IDEMPOTENCY_KEY',422);
    // Serialize holds for one offer without reversing request/offer row-lock order.
    const identity=(await client.query('SELECT id,organization_id,branch_id,offer_id FROM fitment_requests WHERE id=$1',[path[2]])).rows[0];
    if(!identity||user.workspace.kind!=='store'||identity.organization_id!==user.organizationId)throw new VehicleError('FITMENT_REQUEST_NOT_FOUND',404);
    await requireDocumentBranch(client,user,identity.branch_id,'seller.orders',true);
    const last=(await client.query('SELECT offer_binding FROM fitment_request_events WHERE request_id=$1 AND offer_binding IS NOT NULL ORDER BY version DESC LIMIT 1',[identity.id])).rows[0]?.offer_binding as OfferBinding|undefined;
    const requestedOffer=text(input.offerId,100,'INVALID_OFFER');
    const offerId=last?.offerId??identity.offer_id??requestedOffer;
    if(requestedOffer&&offerId!==requestedOffer)throw new VehicleError('INVALID_OFFER',422);
    if(!offerId)throw new VehicleError('RESERVATION_PART_REQUIRED',409);
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('selection-stock:'||$1,0))",[offerId]);
    const row=await readRequest(client,path[2],user,true);
    const prior=(await client.query('SELECT * FROM selection_reservations WHERE request_id=$1',[row.id])).rows[0];
    if(prior?.idempotency_key===input.idempotencyKey&&prior.actor_id===user.id)return {request:await requestView(client,row),replayed:true};
    checkVersion(input.expectedVersion,row.version);
    if(!hasOrderVin(row.vehicle_snapshot?.vin))throw new VehicleError('ORDER_VIN_REQUIRED',422);
    if(row.linked_order_id)throw new VehicleError('FITMENT_REQUEST_CONVERTED',409);
    if(prior&&!prior.cancelled_at&&new Date(prior.expires_at).getTime()>Date.now())throw new VehicleError('RESERVATION_ACTIVE',409);
    const current=(await client.query('SELECT offer_binding FROM fitment_request_events WHERE request_id=$1 AND offer_binding IS NOT NULL ORDER BY version DESC LIMIT 1',[row.id])).rows[0]?.offer_binding as OfferBinding|undefined;
    if((current?.offerId??row.offer_id??requestedOffer)!==offerId)throw new VehicleError('FITMENT_REQUEST_STATE_CONFLICT',409);
    const fresh=await offerById(client,offerId,true);
    if(fresh.organizationId!==row.organization_id||fresh.branchId!==row.branch_id)throw new VehicleError('INVALID_OFFER',422);
    const qty=row.requested_quantity as number|null;
    if(!qty)throw new VehicleError('RESERVATION_QUANTITY_REQUIRED',409);
    const terms=purchasingTerms(fresh.price,qty,fresh.salePackQuantity??1,fresh.minimumSalePacks??1);
    if(!terms||terms.purchaseQuantity!==qty)throw new VehicleError('RESERVATION_PACK_QUANTITY',409);
    if(fresh.stockStatus!=='in_stock'||fresh.quantity===null||fresh.quantity<terms.salePacks)throw new VehicleError('RESERVATION_INSUFFICIENT_STOCK',409);
    const deadline=reservationDayEnd(new Date());const nextVersion=row.version+1;
    await client.query(`INSERT INTO selection_reservations(request_id,request_version,offer_id,sale_packs,quantity,actor_id,idempotency_key,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(request_id) DO UPDATE SET request_version=EXCLUDED.request_version,offer_id=EXCLUDED.offer_id,sale_packs=EXCLUDED.sale_packs,quantity=EXCLUDED.quantity,actor_id=EXCLUDED.actor_id,idempotency_key=EXCLUDED.idempotency_key,expires_at=EXCLUDED.expires_at,cancelled_at=NULL,created_at=now()`,[row.id,nextVersion,offerId,terms.salePacks,qty,user.id,input.idempotencyKey,deadline]);
    // Holding stock is not a claim that the part fits the VIN.
    await addEvent(client,row.id,nextVersion,'confirmed',user,null,binding(fresh),null,deadline.toISOString());
    const updated=(await client.query("UPDATE fitment_requests SET status='confirmed',version=version+1,updated_at=now() WHERE id=$1 RETURNING *",[row.id])).rows[0];
    return {request:await requestView(client,updated),replayed:false};
  }
  if (path.length === 4 && path[3] === 'reply' && method === 'POST') {
    keys(input, ['expectedVersion', 'decision', 'offerId', 'message', 'validUntil']);
    const row = await readRequest(client, path[2], user, true);
    if (!['owner', 'staff'].includes(user.role) || user.organizationId !== row.organization_id) throw new VehicleError('FORBIDDEN', 403);
    await requireDocumentBranch(client,user,row.branch_id,'seller.orders',true);
    const org = (await client.query('SELECT restricted FROM organizations WHERE id=$1 FOR SHARE', [user.organizationId])).rows[0];
    if (!org || org.restricted) throw new VehicleError('STORE_RESTRICTED', 403);
    checkVersion(input.expectedVersion, row.version);
    if (row.linked_order_id) throw new VehicleError('FITMENT_REQUEST_CONVERTED', 409);
    if (!['confirmed', 'need_info', 'unavailable'].includes(input.decision as string)) throw new VehicleError('INVALID_DECISION', 422);
    const decision = input.decision as string;
    const message = text(input.message, 2000, 'INVALID_MESSAGE') ?? (decision==='confirmed'?'Магазин предложил деталь.':decision==='unavailable'?'Нет в наличии.':'Магазин запросил уточнение.');
    let selected: OfferBinding | null = null;
    let evidence: FitmentEvidence | null = null;
    if (decision === 'confirmed') {
      const offerId = text(input.offerId, 100, 'INVALID_OFFER', true)!;
      selected = binding(await offerById(client, offerId,true));
      if (selected.organizationId !== row.organization_id || selected.branchId !== row.branch_id) throw new VehicleError('INVALID_OFFER', 422);
      if (!selected.comparisonIdentity) throw new VehicleError('OFFER_CONDITION_REQUIRED', 422);
      const vehicle = row.vehicle_snapshot as VehicleSnapshot | null;
      if (vehicle) evidence = { id: randomUUID(), kind: 'seller', verdict: 'compatible', vehicleId: vehicle.id, vehicleVersion: vehicle.version,
        configurationId: vehicle.resolution.configurationId, sourceId: row.organization_id, sourceName: 'Explicit store VIN confirmation', dataVersion: `request-${row.version + 1}`,
        checkedAt: new Date().toISOString(), offer: selected, requestId: row.id, authorId: user.id, authorName: user.name,
        reason: message, demo: true };
    } else {
      if (input.offerId !== undefined && input.offerId !== null) throw new VehicleError('INVALID_INPUT', 422);
      // Keep the exact target when a seller withdraws an earlier confirmation of a general request.
      // Otherwise a missing initial offer_id would let the old source green survive that contradiction.
      selected = (await client.query('SELECT offer_binding FROM fitment_request_events WHERE request_id=$1 AND offer_binding IS NOT NULL ORDER BY version DESC LIMIT 1', [row.id])).rows[0]?.offer_binding ?? null;
    }
    await client.query('UPDATE selection_reservations SET cancelled_at=now() WHERE request_id=$1 AND cancelled_at IS NULL',[row.id]);
    const validUntil = decision === 'confirmed' ? proposalDeadline(input.validUntil) : null;
    if (decision !== 'confirmed' && input.validUntil !== undefined) throw new VehicleError('INVALID_INPUT', 422);
    await addEvent(client, row.id, row.version + 1, decision, user, message, selected, evidence, validUntil);
    const updated = (await client.query('UPDATE fitment_requests SET status=$1,version=version+1,updated_at=now() WHERE id=$2 RETURNING *', [decision, row.id])).rows[0];
    return { request: await requestView(client, updated) };
  }
  throw new VehicleError('NOT_FOUND', 404);
}
