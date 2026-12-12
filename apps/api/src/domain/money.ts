import { rent } from './rules.ts';

export function extraCharge(rate: number, minutes: number, tolerance: number, unit: number) {
  const chargeable = Math.max(0,minutes-tolerance);
  return rent(rate,unit ? Math.ceil(chargeable/unit)*unit : chargeable);
}
