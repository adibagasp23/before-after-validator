import { hitungDiskon } from '../core/pricing.js';

export function buatOrder(total, persen, kodePromo) {
  return total - hitungDiskon(total, persen, kodePromo);
}
