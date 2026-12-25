# Before/After Validator (Tauri, tanpa AI)
Validasi perubahan kode secara deterministik: parse semua function & endpoint,
bandingkan BEFORE vs AFTER — proses (call chain), output (response/status/return),
signature — lalu verdict: AMAN atau PERLU REVIEW (breaking).

## Tampilan (Traceworks)
Tema shadcn zinc light: kartu putih, tombol Execute hitam, waterfall bar
hitam, tanpa dark mode/warna-warni. Navigasi case ada di sidebar (icon
hamburger: desktop lipat/buka, mobile drawer). Urutan konten: input yang
dibutuhkan + Execute di atas; worktree & trace adalah output sehingga baru
muncul setelah Execute; response paling bawah. Trace berupa span waterfall
ala OpenTelemetry — klik span untuk attributes & log BEFORE | AFTER
(default collapse, bisa scroll samping). Di atas input ada kartu "Branch
yang dibandingkan": tiap case punya 4 branch (master, develop tahap tengah,
feature/refactor sudah commit, working tree belum commit — dua terakhir
isinya sama persis) yang dipilih lewat combobox pencarian shadcn/ui
(Popover + Command dari cmdk/Radix, komponen di `src/components/ui/`),
lengkap dengan tombol Tukar, peringatan branch sama/isi sama, dan Tempel
kode yang editannya tersimpan ke branch terpilih. Mengganti branch mengubah
kode yang dibandingkan, input yang dibutuhkan, verdict, worktree, dan trace. 7 case asli dengan kasus berbeda (6 per bahasa + 1 core lintas modul) ada di `cases/` (lihat `cases/README.md`): Rust stok gudang,
PHP registrasi, Laravel pembayaran cicilan, Dart ongkir express, JavaScript
transaksi kode promo, TypeScript checkout pajak (verdict BREAKING).

## Jalankan di sini (web preview, engine sama persis)
npm run dev   -> http://localhost:1420
npm test

## Jalankan sebagai aplikasi desktop Tauri
Butuh Rust + WebKitGTK (Linux) / WebView2 (Windows) / Xcode CLT (macOS):
npm install
npm run tauri dev
npm run tauri build

## Validasi folder proyek dari git (CLI, tanpa copy-paste)
node cli.mjs /path/proyek                 # HEAD vs perubahan belum di-commit
node cli.mjs /path/proyek --from HEAD~1 --to HEAD
node cli.mjs /path/proyek --from <id-commit-lama> --to <id-commit-baru>  # diff antar commit yang sudah lewat
node cli.mjs /path/proyek --out laporan.md
node cli.mjs /path/proyek --json          # buat CI; exit 1 kalau breaking
Diff function/endpoint diambil dari file yang berubah, tetapi dampaknya
dipindai ke SELURUH repo versi after: kalau function di core berubah,
pemanggilnya di modul mana pun ikut terdeteksi sebagai "Terdampak lintas
modul" walaupun file modul itu tidak ikut berubah — termasuk pemanggil
berantai (pemanggil dari pemanggil) dan endpoint yang akhirnya memakai
function itu. node_modules, dist, build, vendor, target dilewati.

## Grup perubahan terhubung
Dalam 1 repo bisa banyak perubahan dari file mana pun. Perubahan tidak
dipilih per file, tapi dikelompokkan per flow yang saling terhubung
(`src/groups.js`, deterministik): function berubah + pemanggil + yang
dipanggil + endpoint/command pintu masuk + DTO yang sama + tabel DB /
target integrasi yang sama. Yang tidak terhubung ke flow mana pun masuk
grup "Lainnya". Laporan CLI dan `--json` menyertakan `groups` (judul
pintu masuk, file, field baru, transaksi DB, integrasi, verdict per grup).
Di UI: pilih before/after -> card grup -> klik grup untuk detail dan
checkbox per file/function; pilihan sebagian memberi peringatan grup
kepotong. Penelusuran ke bawah mengikuti function yang dipanggil sampai
function terakhir (daun), termasuk helper yang tidak berubah berantai;
tiap callee di laporan/`--json` membawa `depth`, `direct`, `via`, `leaf`,
dan status `tidak berubah` (aman siklus). Contoh multi-flow: `cases/case-multi-flow` (POST /api/invoice,
POST /api/ongkir, Lainnya).

## Compare antar branch
node cli.mjs /path/proyek --branch main              # main vs working tree aktif
node cli.mjs /path/proyek --branch main --to feature  # antar branch
Di aplikasi Tauri: pilih folder proyek -> daftar branch muncul (list_branches)
-> pilih branch pembanding -> file yang belum ada di branch itu terdeteksi
(changed_files) -> isi before/after diambil per file (file_at) -> analyzer jalan.

## Tinker (tes function langsung, kaya php tinker)
node tinker.mjs --before lama.js --after baru.js --call "hitungTotal([{harga:100}],30)"
node tinker.mjs --file app.php --call "hitungTotal([100,50])"
Output before vs after dibandingkan; exit 1 kalau berubah.

## Bahasa yang didukung analyzer
JS/TS/JSX/TSX, PHP/Laravel, Python (FastAPI/Flask), Go (Gin), Rust,
Java/C# (Spring), Ruby, Dart/Flutter, C/C++, Kotlin, Swift.

## Mode Telescope (eksekusi + tangkap transaksi)
node capture.mjs --before lama.js --after baru.js --call "transaksi({total:1000})"
Function dijalankan beneran; semua INSERT/UPDATE/DELETE/SELECT/EMAIL/CACHE/QUEUE
terekam dengan nilai aslinya, lalu dibandingkan before vs after.
Laravel asli: di tinker pakai DB::listen(fn($q)=>print($q->sql)) sebelum
memanggil function-nya — pola yang sama seperti Telescope.
