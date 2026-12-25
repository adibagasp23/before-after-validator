async fn harga(Json(input): Json<Input>) -> Json<i32> { let d=input.total*input.persen/100 + if input.opsi {5000} else {0}; db_insert("log_harga", input.total, d); Json(input.total-d) }
fn router() { Router::new().route("/api/harga", post(harga)); }
