import { bulatkanDiskon } from './diskon-helper.js';

export function hitungDiskon(total, persen, kodePromo) {
  const diskon = bulatkanDiskon(total * persen / 100 + (kodePromo === 'HEMAT' ? 5000 : 0));
  db.insert('log_diskon', { total, persen, kodePromo, diskon });
  if (kodePromo) db.delete('kupon', { kode: kodePromo });
  return diskon;
}
