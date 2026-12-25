export async function hitungTotal(items, diskon){ const t=items.reduce((a,b)=>a+b.harga,0); return t-(diskon||0); }
app.post('/api/order', async (req,res)=>{
  const total = await hitungTotal(req.body.items, req.body.diskon);
  const order = await simpanOrder(total);
  await kirimEmail(order);
  res.status(201).json({id:order.id,total,diskon:req.body.diskon||0});
});
