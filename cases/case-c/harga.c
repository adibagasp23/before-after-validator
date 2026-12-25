int hitung_harga(int total,int persen,int tunai){ int d=total*persen/100+(tunai?5000:0); db_insert("log_harga",total,d); return total-d; }
