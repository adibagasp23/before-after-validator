from flask import Flask, request, jsonify
app=Flask(__name__)
@app.post('/api/harga')
def harga():
    total=request.json['total']; persen=request.json['persen']; opsi=request.json['opsi']
    diskon=total*persen//100+(5000 if opsi else 0)
    db.insert('log_harga', {'total': total, 'diskon': diskon})
    return jsonify(total=total-diskon)
