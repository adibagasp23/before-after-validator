let hitung_harga total persen kampus = let diskon = total * persen / 100 + if kampus then 5000 else 0 in Db.insert "log_harga" total diskon; total - diskon
