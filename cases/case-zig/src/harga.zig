pub fn hitungHarga(total: i32, persen: i32, native: bool) i32 { const d = @divTrunc(total * persen, 100) + if (native) @as(i32,5000) else 0; dbInsert("log_harga", total, d); return total - d; }
