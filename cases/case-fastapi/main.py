from fastapi import FastAPI
app=FastAPI()
@app.post('/api/harga')
def harga(total: int, persen: int, opsi: bool):
    diskon=total*persen//100+(5000 if opsi else 0)
    db.insert('log_harga', {'total': total, 'diskon': diskon})
    return {'total': total-diskon}
