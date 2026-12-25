export async function hitungTotal(items){ return items.reduce((a,b)=>a+b.harga,0); }
app.post('/api/order', async (req,res)=>{
  const total = await hitungTotal(req.body.items);
  const order = await simpanOrder(total);
  res.status(201).json({id:order.id,total});
});
