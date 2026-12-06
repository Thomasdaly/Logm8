import type { RestLocation } from '@logm8/rules-engine';

/** Where a rest is taken (the rules engine's rest locations), as shown to the driver. */
export const REST_PLACES: ReadonlyArray<{ value: RestLocation; label: string; twoUpOnly?: boolean }> = [
  { value: 'stationary_out_of_vehicle', label: 'Out of vehicle' },
  { value: 'sleeper_berth_stationary', label: 'Sleeper berth (parked)' },
  { value: 'sleeper_berth_moving', label: 'Sleeper berth (moving)', twoUpOnly: true },
  { value: 'in_vehicle_other', label: 'In vehicle (not sleeper)' },
];

export function restPlaceLabel(v: RestLocation | null | undefined): string {
  return REST_PLACES.find((p) => p.value === v)?.label ?? 'Place not recorded';
}
