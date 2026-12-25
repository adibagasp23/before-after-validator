def hitungHarga(total: Int, persen: Int, enterprise: Boolean): Int = { val d = total * persen / 100 + (if (enterprise) 5000 else 0); db.insert("log_harga", total, d); total - d }
