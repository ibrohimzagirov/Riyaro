import type {PublicBranch} from './public-branch';
import type { ComparisonIdentity } from './catalog-comparison';

export type VehicleDetails = { make?: string; model?: string; year?: number; engine?: string; body?: string; transmission?: string; trim?: string };
export type VehicleResolution = {
  status: 'resolved' | 'ambiguous' | 'unsupported' | 'unavailable';
  sourceId: string; sourceName: string; dataVersion: string; checkedAt: string;
  configurationId: string | null; details: VehicleDetails;
  fieldSources: Partial<Record<keyof VehicleDetails, 'demo_source' | 'manual' | 'manual_unknown'>>;
  demo: true; reason: string;
};
/** Private: only the owner and explicit request/order recipients may receive this shape. */
export type VehicleSnapshot = {
  id: string; version: number; nickname: string; vin: string; vinLast4: string;
  details: VehicleDetails; resolution: VehicleResolution;
};
export type Vehicle = VehicleSnapshot & { vinOriginal: string; createdAt: string; updatedAt: string };
/** Safe for labels; never contains the full VIN. */
export type VehicleLabel = Pick<VehicleSnapshot, 'id' | 'version' | 'nickname' | 'vinLast4' | 'details'>;
export type OfferBinding = {
  branchId?:string;branch?:PublicBranch|null;offerId: string; organizationId: string; partNumber: string; brand: string; category: string;
  comparisonIdentity: ComparisonIdentity | null; price: string|null; salePackQuantity?:number;minimumSalePacks?:number;partKind?:'original'|'analog'|'unspecified';currency: string; vatIncluded: boolean;
  sourceRevision: number; sourceUpdatedAt: string; stockStatus?: string; availableQuantity?: number | null; checkedAt?: string;
};
export type FitmentEvidence = {
  id: string; kind: 'demo_source' | 'seller'; verdict: 'compatible' | 'incompatible' | 'needs_check';
  vehicleId: string; vehicleVersion: number; configurationId: string | null;
  sourceId: string; sourceName: string; dataVersion: string; checkedAt: string;
  offer: OfferBinding; requestId?: string; authorId?: string; authorName?: string; reason: string; demo: true;
};
export type FitmentResult = {
  status: 'source_confirmed' | 'seller_confirmed' | 'needs_check' | 'incompatible' | 'not_checked';
  evidence: FitmentEvidence[]; reason: string;
};
export type FitmentRequestEvent = {
  id: string; version: number; decision: 'submitted' | 'confirmed' | 'need_info' | 'unavailable' | 'customer_reply';
  actorId: string; actorName: string; actorRole: string; message: string | null;
  offer: OfferBinding | null; evidence: FitmentEvidence | null; validUntil: string | null; createdAt: string;
};
export type FitmentRequest = {
  unreadCount?:number;
  reservation?:{offerId:string;quantity:number;salePacks:number;expiresAt:string;status:'active'|'expired'|'cancelled'}|null;
  requestedQuantity?:number|null;
  chatLatest?:{text:string;createdAt:string}|null;
  id: string; buyerId: string; buyerName: string; organizationId: string;branchId?:string;branch?:PublicBranch|null;
  storeName: { ar: string; en: string; ru: string }; city: string;
  vehicle: VehicleSnapshot | null; contextMode: 'general' | 'vehicle'; linkedOrderId: string | null; offerId: string | null; query: string | null; category: string | null;
  message: string | null; status: 'submitted' | 'confirmed' | 'need_info' | 'unavailable';
  version: number; history: FitmentRequestEvent[]; createdAt: string; updatedAt: string; demo: true;
};
export type DemoVehicleScenario = { vin: string; nickname: string; status: VehicleResolution['status'] };
export type VehicleProviderStatus = {
  id: string; name: string; mode: 'demo'; realProviderConnected: false;
  automaticProductionFitmentAvailable: false; sendsVinExternally: false; dataVersion: string;
};
export type VehicleGarage = { vehicles: Vehicle[]; activeVehicleId: string | null; city: string | null; provider: VehicleProviderStatus; demoScenarios: DemoVehicleScenario[] };
