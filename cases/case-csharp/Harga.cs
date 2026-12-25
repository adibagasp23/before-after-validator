class Harga { int HitungHarga(int total,int persen,bool premium){ int d=total*persen/100+(premium?5000:0); Db.Insert("log_harga", total, d); return total-d; } }
