# Cases

7 case asli, kasusnya berbeda-beda (6 per bahasa + 1 core lintas modul). Tiap case adalah snapshot
persis dari repo aslinya: file `*.before.*` = versi commit HEAD,
file tanpa `.before` = working tree (perubahan belum commit).

- case-rust — stok gudang: `cek_stok`/`kurangi_stok` tambah parameter
  `reservasi` + log `UPDATE gudang` (`src/main.rs`)
- case-php — registrasi: function baru `rapikanNama` (trim) sebelum
  `Db::insert('users')` (`src/registrasi.php`)
- case-laravel — pembayaran cicilan: field `cicilan`,
  `JadwalCicilan::create`, email `BuktiBayar` (`src/TransaksiController.php`)
- case-dart — ongkir express: parameter `express` (+15000) + log
  `INSERT log_ongkir` (`src/transaksi.dart`)
- case-vibe-code (JavaScript) — transaksi kode promo: parameter
  `kodePromo` (−5000), insert `log_diskon`, delete `kupon`, email
  (`src/transaksi.js`)
- case-typescript — checkout pajak 11%: response `total` diganti
  `subtotal`/`pajak`/`grand_total` → verdict BREAKING (`src/checkout.ts`)
- case-core-modul — core lintas modul: `core/pricing.js::hitungDiskon`
  tambah parameter `kodePromo` + `INSERT log_diskon`/`DELETE kupon`; pemanggil di
  `modules/order.js`, `modules/invoice.js`, dan endpoint `api.js`
  tidak ikut berubah tapi terdeteksi terdampak

Data eksekusi (input, span, attributes/log, response, verdict) ada di
`src/case-data.js`, diturunkan deterministik dari diff tiap case — tanpa AI.
Repo case aslinya tidak diubah oleh aplikasi ini.
