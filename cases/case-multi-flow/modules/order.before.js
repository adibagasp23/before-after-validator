import { hitungDiskon } from '../core/pricing.js';

export function buatOrder(total, persen) {
  return total - hitungDiskon(total, persen);
}
