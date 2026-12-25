interface Item { harga: number; qty: number; }

export function subtotal(items: Item[]): number {
  let total = 0;
  items.forEach((item) => { total += item.harga * item.qty; });
  return total;
}

app.post('/checkout', async (req, res) => {
  const sub = subtotal(req.body.items);
  const pajak = sub * 11 / 100;
  const grandTotal = sub + pajak;
  await db.insert('orders', { subtotal: sub, pajak, grand_total: grandTotal });
  res.status(201).json({ subtotal: sub, pajak, grand_total: grandTotal });
});
