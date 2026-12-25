int hitungHarga(int total,int persen,bool kartu){ int d=total*persen/100+(kartu?5000:0); db.insert("log_harga",total,d); return total-d; }
