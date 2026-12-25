int hitungHarga(int total,int persen,BOOL ios){ int d=total*persen/100+(ios?5000:0); [Db insert:@"log_harga" total:total diskon:d]; return total-d; }
