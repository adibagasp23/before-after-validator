fn cek_stok(stok: i64, qty: i64, reservasi: i64) -> bool { stok - reservasi >= qty }
fn kurangi_stok(stok: i64, qty: i64, reservasi: i64) -> i64 {
    println!("UPDATE gudang stok={} reservasi={}", stok - qty, reservasi);
    if cek_stok(stok, qty, reservasi) { stok - qty } else { stok }
}
