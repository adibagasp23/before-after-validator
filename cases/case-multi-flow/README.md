# case-multi-flow — contoh 1 repo banyak flow

Contoh grup perubahan terhubung: perubahan di repo yang sama terbagi jadi
grup per flow, bukan per file.

- Flow invoice: `core/pricing.js` + `modules/order.js` berubah, terhubung
  lewat call graph ke `modules/invoice.js` dan pintu masuk `POST /api/invoice`.
  Field baru `kodePromo`, INSERT `log_diskon`, DELETE `kupon`. Ke bawah:
  `hitungDiskon` memanggil helper tidak berubah `bulatkanDiskon` ->
  `rapikanDiskon` (function terakhir) di `core/diskon-helper.js`.
- Flow ongkir: `modules/ongkir.js` berubah, pintu masuk `POST /api/ongkir`.
  Field baru `express`, INSERT `log_ongkir`.
- Lainnya: `util/format.js` berubah internal saja, tidak terhubung ke flow
  mana pun.

File `*.before.js` adalah versi before, file tanpa `.before` versi after.
Dipakai test `groups.test.mjs` dan panel grup di UI; bukan repository
contoh ke-43 di Beranda.
