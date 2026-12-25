def hitung_harga(total, persen, member):
    diskon = total * persen / 100 + (5000 if member else 0)
    db.insert('log_harga', {'total': total, 'diskon': diskon})
    return total - diskon
