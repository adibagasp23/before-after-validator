import { buatOrder } from './order.js';
import { buatPromo } from './promo.js';

export function buatInvoice(total, persen) {
  const order = buatOrder(total, persen);
  const promo = buatPromo(total, persen);
  return { order, promo };
}
