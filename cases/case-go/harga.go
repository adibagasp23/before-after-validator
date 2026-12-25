package main
func HitungHarga(total int, persen int, grosir bool) int { d:=total*persen/100; if grosir { d+=5000 }; dbInsert("log_harga", total, d); return total-d }
