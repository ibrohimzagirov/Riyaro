import {DEMO_SEARCH_VIN,DEMO_SEARCH_CONFIGURATION,demoVinOffers} from './demo-vin-fixtures';
import type { DemoVehicleScenario, VehicleDetails, VehicleProviderStatus, VehicleResolution } from './vehicle-types';

export const vehicleProvider: VehicleProviderStatus = {
  id: 'nurtech-synthetic-v1', name: 'NurTech synthetic VIN fixtures', mode: 'demo',
  realProviderConnected: false, automaticProductionFitmentAvailable: false, sendsVinExternally: false, dataVersion: '2026-11-06.1',
};
const vins = Array.from({ length: 6 }, (_, i) => `ZZZ${String(i + 1).padStart(14, '0')}`);
export const demoVehicleScenarios: DemoVehicleScenario[] = [
  { vin: vins[0], nickname: 'Demo sedan · filter', status: 'resolved' },
  { vin: vins[1], nickname: 'Demo crossover · brakes', status: 'resolved' },
  { vin: vins[2], nickname: 'Demo compact · ignition', status: 'resolved' },
  { vin: vins[3], nickname: 'Demo · ambiguous configuration', status: 'ambiguous' },
  { vin: vins[4], nickname: 'Demo · source unavailable', status: 'unavailable' },
  { vin: vins[5], nickname: 'Demo · unsupported vehicle', status: 'unsupported' },
];
const configurations: VehicleDetails[] = [
  { make: 'NurTech Demo', model: 'Sedan A', year: 2024, engine: 'Synthetic engine A', body: 'Sedan', transmission: 'Synthetic automatic', trim: 'Fixture A' },
  { make: 'NurTech Demo', model: 'Crossover B', year: 2023, engine: 'Synthetic engine B', body: 'Crossover', transmission: 'Synthetic automatic', trim: 'Fixture B' },
  { make: 'NurTech Demo', model: 'Compact C', year: 2022, engine: 'Synthetic engine C', body: 'Hatchback', transmission: 'Synthetic manual', trim: 'Fixture C' },
];
/** Entirely local. Unknown VINs are never decoded or sent to a third party. */
export function resolveDemoVin(vin: string): VehicleResolution {
  if (vin === DEMO_SEARCH_VIN) return {
    status: 'resolved', sourceId: vehicleProvider.id, sourceName: vehicleProvider.name, dataVersion: vehicleProvider.dataVersion,
    checkedAt: new Date().toISOString(), configurationId: DEMO_SEARCH_CONFIGURATION,
    details: { make: 'NurTech Demo', model: 'VIN test 619187' }, fieldSources: { make: 'demo_source', model: 'demo_source' },
    demo: true, reason: 'OWNER_REQUESTED_SYNTHETIC_TEST_ONLY',
  };
  const index = vins.indexOf(vin);
  const status = index >= 0 ? demoVehicleScenarios[index].status : 'unsupported';
  const details = index >= 0 && index < 3 ? { ...configurations[index] } : {};
  return {
    status, sourceId: vehicleProvider.id, sourceName: vehicleProvider.name, dataVersion: vehicleProvider.dataVersion,
    checkedAt: new Date().toISOString(), configurationId: status === 'resolved' ? `demo-config-${index + 1}` : null,
    details, fieldSources: Object.fromEntries(Object.keys(details).map(key => [key, 'demo_source'])), demo: true,
    reason: status === 'resolved' ? 'SYNTHETIC_VEHICLE_ONLY' : index < 0 ? 'REAL_PROVIDER_NOT_CONNECTED' : `DEMO_${status.toUpperCase()}`,
  };
}
/** Explicit configuration-to-offer fixtures, never inferred from a brand or vehicle name. */
export const demoFitmentMap: Record<string, { compatible: string[]; incompatible: string[] }> = {
  [DEMO_SEARCH_CONFIGURATION]: { compatible: demoVinOffers.map(offer=>offer.id), incompatible: [] },
  'demo-config-1': { compatible: ['fixture-1', 'fixture-2', 'fixture-3', 'fixture-10'], incompatible: ['fixture-4', 'fixture-5'] },
  'demo-config-2': { compatible: ['fixture-4', 'fixture-5'], incompatible: ['fixture-1', 'fixture-2', 'fixture-3', 'fixture-10'] },
  'demo-config-3': { compatible: ['fixture-6', 'fixture-7'], incompatible: ['fixture-4', 'fixture-5'] },
};
