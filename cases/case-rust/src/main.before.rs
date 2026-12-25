fn cek_stok(stok: i64, qty: i64) -> bool { stok >= qty }
fn kurangi_stok(stok: i64, qty: i64) -> i64 { if cek_stok(stok, qty) { stok - qty } else { stok } }
