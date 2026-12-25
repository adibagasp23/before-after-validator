interface Item { harga: number; qty: number; }

export function subtotal(items: Item[]): number {
  let total = 0;
  items.forEach((item) => { total += item.harga * item.qty; });
  return total;
}

app.post('/checkout', async (req, res) => {
  const total = subtotal(req.body.items);
  await db.insert('orders', { total });
  res.status(201).json({ total });
});
