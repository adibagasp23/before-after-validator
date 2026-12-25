fun hitungHarga(total: Int, persen: Int, aplikasi: Boolean): Int { val d = total * persen / 100 + if (aplikasi) 5000 else 0; db.insert("log_harga", total, d); return total - d }
