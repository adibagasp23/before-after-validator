class Harga { int hitungHarga(int total,int persen,boolean loyal){ int d=total*persen/100+(loyal?5000:0); db.insert("log_harga", total, d); return total-d; } }
