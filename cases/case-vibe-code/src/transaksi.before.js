function diskon(total, persen) {
  return total - (total * persen) / 100;
}
async function transaksi(input) {
  const total = diskon(input.total, input.persen);
  const t = await db.insert('transaksi', { total });
  await db.update('produk', { id: input.produk_id }, { stok: '-qty' });
  return { id: t.id, total };
}
