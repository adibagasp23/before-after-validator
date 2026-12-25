export function hitungOngkir(berat, express) {
  const ongkir = berat * 9000 + (express ? 15000 : 0);
  db.insert('log_ongkir', { berat, express, ongkir });
  return ongkir;
}
