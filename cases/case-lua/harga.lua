function hitung_harga(total, persen, guild) local d = total * persen / 100 + (guild and 5000 or 0); db.insert('log_harga', total, d); return total - d end
