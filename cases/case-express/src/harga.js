const express=require('express'); const app=express();
app.post('/api/harga',async(req,res)=>{ const total=req.body.total; const persen=req.body.persen; const opsi=req.body.opsi; const diskon=total*persen/100+(opsi?5000:0); await db.insert('log_harga',{total,diskon}); res.json({total: total-diskon}); });
