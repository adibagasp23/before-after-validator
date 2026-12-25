import { hitungDiskon } from '../core/pricing.js';

export function buatPromo(total, persen) {
  return hitungDiskon(total, persen);
}
