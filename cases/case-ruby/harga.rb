def hitung_harga(total, persen, langganan)
  diskon = total * persen / 100 + (langganan ? 5000 : 0)
  db.insert('log_harga', total: total, diskon: diskon)
  total - diskon
end
