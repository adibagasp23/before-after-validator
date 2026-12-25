func hitungHarga(total: Int, persen: Int, applePay: Bool) -> Int { let d = total * persen / 100 + (applePay ? 5000 : 0); db.insert("log_harga", total, d); return total - d }
