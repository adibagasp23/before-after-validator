let hitungHarga = (total, persen, web) => { let diskon = total * persen / 100 + if web {5000} else {0}; Db.insert("log_harga", total, diskon); total - diskon }
