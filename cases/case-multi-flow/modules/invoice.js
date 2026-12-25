import { buatOrder } from './order.js';

export function buatInvoice(total, persen, kodePromo) {
  return buatOrder(total, persen, kodePromo);
}
