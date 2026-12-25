function diskon(total,persen,kodePromo){
  const hasil=total-total*persen/100;
  db.insert('log_diskon',{total,persen,kodePromo});
  if(kodePromo)db.delete('kupon',{kode:kodePromo});
  return hasil;
}
async function transaksi(input){
  const total=await diskon(input.total,input.persen,input.kodePromo);
  const t=await db.insert('transaksi',{total});
  await db.update('produk',{id:input.produk_id},{stok:'-qty'});
  mail.send(input.email,'Transaksi berhasil');
  return {id:t.id,total};
}
