#[tauri::command]
fn hitung_harga(total: i32, persen: i32, opsi: bool) -> i32 { let d=total*persen/100 + if opsi {5000} else {0}; db_insert("log_harga", total, d); total-d }
