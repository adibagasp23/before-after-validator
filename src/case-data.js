// Data 7 case asli (6 per bahasa + 1 core lintas modul), disinkronkan dengan Space sidebar
// (slug before-after-validator) termasuk pemilih branch 2026-12-24 malam.
//
// Tiap case punya 4 branch dengan isi file yang benar-benar berbeda:
//   master       = kode awal (cases/*/src/*.before.*)
//   develop      = tahap tengah (developCode di bawah)
//   feature/...  = perubahan final, sudah commit (cases/*/src/*.*)
//   working-tree = perubahan final yang sama, belum commit
// Feature/refactor dan working tree isinya sama persis, jadi membandingkan
// keduanya = tidak ada diff. Default: master -> working tree.
//
// Eksekusi deterministik TANPA AI: snapshot tiap tahap (master/develop/after)
// diturunkan langsung dari isi branch, lalu verdict dihitung dari langkah
// perubahan yang dilewati pasangan branch yang dipilih.

const side = (attrs = {}, logs = []) => ({ attrs, logs });
const absent = () => side({ 'span.status': 'tidak ada di branch ini' }, []);

export const STAGE_ORDER = { master: 0, develop: 1, after: 2 };
const RANK = { AMAN: 0, REVIEW: 1, BREAKING: 2 };

const branch = (id, label, note, stage) => ({ id, label, note, stage });

// Branch standar per case; hanya branch ketiga + note yang beda per case.
const branches = (notes, featureId, featureLabel) => [
  branch('master', 'master · HEAD', notes[0], 'master'),
  branch('develop', 'develop · integrasi', notes[1], 'develop'),
  branch(featureId, featureLabel, notes[2], 'after'),
  branch('working-tree', 'working tree · belum commit', notes[3], 'after'),
];

// Commit lama asli tiap repo case (hash/pesan/tanggal dari git log repo
// case-*), dipetakan ke tahap snapshot yang isinya paling dekat. Isi kode
// yang dieksekusi tetap snapshot adaptasi, sama seperti sidebar; diff commit
// asli beneran dibaca CLI/Tauri (list_commits + --from/--to).
const commit = (hash, message, date, stage, note) => ({
  id: hash, kind: 'commit', label: `${hash} · ${message}`,
  note: `Commit lama ${date}. ${note}`, stage,
});

// Semua ref yang bisa dipilih Before/After: commit lama dulu, lalu branch.
export const refsOf = (c) => [...(c.commits || []), ...c.branches];

export const branchOf = (c, id) =>
  refsOf(c).find((b) => b.id === id) || c.branches[0];

// Terima id branch ('feature/cicilan') atau nama tahap ('after').
export const stageOf = (c, id) =>
  STAGE_ORDER[id] !== undefined ? id : branchOf(c, id).stage;

// Input yang dibutuhkan pasangan branch: input bertanda `since` hanya muncul
// bila salah satu sisi sudah mencapai tahap itu.
export const inputsFor = (c, beforeId, afterId) => {
  const top = Math.max(
    STAGE_ORDER[stageOf(c, beforeId)],
    STAGE_ORDER[stageOf(c, afterId)],
  );
  return c.inputs.filter(
    (i) => !i.since || STAGE_ORDER[i.since] <= top,
  );
};

function defineCase(def) {
  return {
    ...def,
    run(vals, beforeId = 'master', afterId = 'working-tree') {
      const bStage = stageOf(def, beforeId);
      const aStage = stageOf(def, afterId);
      const b = def.snapshot(bStage, vals);
      const a = def.snapshot(aStage, vals);
      const spans = def.spanDefs.map((d) => ({
        ...d,
        before: b.sides[d.sideKey || d.name] || absent(),
        after: a.sides[d.sideKey || d.name] || absent(),
      }));

      const from = STAGE_ORDER[bStage];
      const to = STAGE_ORDER[aStage];
      const noDiff = from === to;
      let verdict = 'AMAN';
      const reasons = [];
      if (noDiff) {
        reasons.push('Tidak ada diff — isi file sama persis di kedua branch.');
      } else {
        const forward = to > from;
        for (const ch of def.changes) {
          // step 1 = master<->develop, step 2 = develop<->after
          const crossed = forward
            ? from < ch.step && to >= ch.step
            : from >= ch.step && to < ch.step;
          if (!crossed) continue;
          const level = forward ? ch.level : ch.reverseLevel || ch.level;
          if (RANK[level] > RANK[verdict]) verdict = level;
          reasons.push(...(forward ? ch.forward : ch.reverse || ch.forward));
        }
      }

      return {
        verdict,
        reasons,
        spans,
        noDiff,
        beforeBranch: branchOf(def, beforeId),
        afterBranch: branchOf(def, afterId),
        response: {
          ...(def.responseStatus ? { status: def.responseStatus } : {}),
          before: b.response,
          after: a.response,
        },
      };
    },
  };
}

export const CASES = [
  defineCase({
    id: 'case-rust', lang: 'Rust', title: 'Stok gudang + reservasi',
    repo: 'case-rust', file: 'src/main.rs',
    commits: [
      commit('72d8800', 'case stok', '24 Des 2026', 'after', 'Reservasi + log update gudang sudah masuk.'),
      commit('b950058', 'awal', '24 Des 2026', 'master', 'Stok gudang awal, belum ada reservasi.'),
    ],
    branches: branches(
      [
        'Stok gudang awal, belum ada reservasi.',
        'Reservasi sudah masuk cek_stok/kurangi_stok, log update gudang belum ada.',
        'Reservasi + log update gudang, sudah di-commit.',
        'Reservasi + log update gudang, belum di-commit.',
      ],
      'feature/reservasi-stok',
      'feature/reservasi-stok · sudah commit',
    ),
    developCode:
      'fn cek_stok(stok: i64, qty: i64, reservasi: i64) -> bool { stok - reservasi >= qty }\n' +
      'fn kurangi_stok(stok: i64, qty: i64, reservasi: i64) -> i64 {\n' +
      '    if cek_stok(stok, qty, reservasi) { stok - qty } else { stok }\n' +
      '}\n',
    inputs: [
      { name: 'stok', type: 'number', def: 100 },
      { name: 'qty', type: 'number', def: 30 },
      { name: 'reservasi', type: 'number', def: 80, since: 'develop' },
    ],
    spanDefs: [
      { name: 'kurangi_stok', kind: 'function', depth: 0, start: 0, width: 100 },
      { name: 'cek_stok', kind: 'function', depth: 1, start: 8, width: 55 },
      { name: 'println! UPDATE gudang', kind: 'log', depth: 1, start: 68, width: 26 },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW',
        forward: [
          'Signature cek_stok & kurangi_stok tambah parameter reservasi — caller lama harus disesuaikan.',
          'Stok yang bisa diambil sekarang dikurangi reservasi, hasil bisa berbeda untuk input yang sama.',
        ],
        reverse: [
          'Signature cek_stok & kurangi_stok kehilangan parameter reservasi — caller yang sudah mengirim reservasi harus disesuaikan.',
          'Reservasi tidak lagi mengurangi stok yang bisa diambil, hasil bisa berbeda untuk input yang sama.',
        ],
      },
      {
        step: 2, level: 'REVIEW',
        forward: ['Log UPDATE gudang baru muncul di AFTER.'],
        reverse: ['Log UPDATE gudang hilang di AFTER.'],
      },
    ],
    snapshot(stage, { stok, qty, reservasi }) {
      const withRes = stage !== 'master';
      const cek = withRes ? stok - reservasi >= qty : stok >= qty;
      const out = cek ? stok - qty : stok;
      const sides = {
        kurangi_stok: side({
          'fn.params': withRes
            ? `stok=${stok}, qty=${qty}, reservasi=${reservasi}`
            : `stok=${stok}, qty=${qty}`,
          'fn.return': out,
        }),
        cek_stok: side({
          'cek.rumus': withRes ? `${stok} - ${reservasi} >= ${qty}` : `${stok} >= ${qty}`,
          'cek.hasil': cek,
        }),
      };
      if (stage === 'after') {
        sides['println! UPDATE gudang'] = side(
          {},
          [`UPDATE gudang stok=${stok - qty} reservasi=${reservasi}`],
        );
      }
      return { response: { stok_akhir: out }, sides };
    },
  }),

  defineCase({
    id: 'case-php', lang: 'PHP', title: 'Registrasi — nama dirapikan',
    repo: 'case-php', file: 'src/registrasi.php',
    commits: [
      commit('806f392', 'case registrasi', '24 Des 2026', 'after', 'Nama sudah dirapikan di registrasi.'),
      commit('d5602af', 'awal', '24 Des 2026', 'master', 'Registrasi awal sebelum nama dirapikan.'),
    ],
    branches: branches(
      [
        'Registrasi awal, nama disimpan apa adanya.',
        'rapikanNama sudah dipakai untuk nama dan email di-trim.',
        'Refactor rapikan nama, sudah di-commit.',
        'Refactor rapikan nama, belum di-commit.',
      ],
      'refactor/rapikan-nama',
      'refactor/rapikan-nama · sudah commit',
    ),
    developCode:
      '<?php\n' +
      'function rapikanNama(string $nama): string {\n' +
      '    return trim($nama);\n' +
      '}\n' +
      'function daftar(array $input): array {\n' +
      "    Db::insert('users', [\n" +
      "        'nama' => rapikanNama($input['nama']),\n" +
      "        'email' => trim($input['email']),\n" +
      "        'password' => $input['password'],\n" +
      '    ]);\n' +
      "    return ['status' => 'terdaftar'];\n" +
      '}\n',
    inputs: [
      { name: 'nama', type: 'text', def: '  Budi Santoso  ' },
      { name: 'email', type: 'email', def: 'budi@example.com' },
      { name: 'password', type: 'text', def: 'rahasia123' },
    ],
    spanDefs: [
      { name: 'daftar', kind: 'function', depth: 0, start: 0, width: 100 },
      { name: 'rapikanNama', kind: 'function', depth: 1, start: 8, width: 34 },
      { name: "Db::insert('users')", kind: 'db', depth: 1, start: 48, width: 44 },
    ],
    changes: [
      {
        step: 1, level: 'AMAN',
        forward: [
          'Function baru rapikanNama hanya trim() nama sebelum insert (di develop email juga di-trim).',
          'Response sama persis: status terdaftar.',
        ],
        reverse: [
          'rapikanNama hilang — nama (dan email) kembali disimpan apa adanya.',
          'Response sama persis: status terdaftar.',
        ],
      },
      {
        step: 2, level: 'AMAN',
        forward: [
          'Email kembali disimpan apa adanya — trim email di develop tidak diteruskan ke refactor final.',
          'Response sama persis: status terdaftar.',
        ],
        reverse: [
          'Di develop email ikut di-trim sebelum insert.',
          'Response sama persis: status terdaftar.',
        ],
      },
    ],
    snapshot(stage, { nama, email }) {
      const namaSimpan = stage === 'master' ? nama : nama.trim();
      const emailSimpan = stage === 'develop' ? email.trim() : email;
      const sides = {
        daftar: side({ 'input.nama': JSON.stringify(nama), 'input.email': email }),
        "Db::insert('users')": side(
          {
            'db.table': 'users',
            'db.nama': JSON.stringify(namaSimpan),
            'db.email': emailSimpan,
            'db.password': '••••••••',
          },
          [`INSERT users nama=${JSON.stringify(namaSimpan)} email=${emailSimpan}`],
        ),
      };
      if (stage !== 'master') {
        sides.rapikanNama = side({
          'fn.params': `nama=${JSON.stringify(nama)}`,
          'fn.return': JSON.stringify(nama.trim()),
        });
      }
      return { response: { status: 'terdaftar' }, sides };
    },
  }),

  defineCase({
    id: 'case-laravel', lang: 'Laravel', title: 'Pembayaran cicilan',
    repo: 'case-laravel', file: 'src/TransaksiController.php',
    commits: [
      commit('0603c23', 'case pembayaran', '24 Des 2026', 'after', 'Pembayaran cicilan sudah masuk.'),
      commit('eda10f4', 'awal', '24 Des 2026', 'master', 'Pembayaran awal, belum ada cicilan.'),
    ],
    branches: branches(
      [
        'Pembayaran awal, belum ada cicilan.',
        'Cicilan + jadwal cicilan sudah masuk, email bukti bayar belum ada.',
        'Cicilan + email bukti bayar, sudah di-commit.',
        'Cicilan + email bukti bayar, belum di-commit.',
      ],
      'feature/cicilan',
      'feature/cicilan · sudah commit',
    ),
    developCode:
      '<?php\n' +
      'class PembayaranController {\n' +
      '  public function bayar($request){\n' +
      "    Pembayaran::create(['total'=>$request->total,'metode'=>$request->metode,'cicilan'=>$request->cicilan]);\n" +
      "    if($request->cicilan) JadwalCicilan::create(['bulan'=>$request->cicilan]);\n" +
      "    return response()->json(['status'=>'lunas']);\n" +
      '  }\n' +
      '}\n',
    inputs: [
      { name: 'total', type: 'number', def: 1200000 },
      { name: 'metode', type: 'text', def: 'transfer' },
      { name: 'cicilan', type: 'number', def: 12, since: 'develop' },
      { name: 'email', type: 'email', def: 'budi@example.com', since: 'after' },
    ],
    spanDefs: [
      { name: 'PembayaranController::bayar', kind: 'function', depth: 0, start: 0, width: 100 },
      { name: 'Pembayaran::create', kind: 'db', depth: 1, start: 6, width: 38 },
      { name: 'JadwalCicilan::create', kind: 'db', depth: 1, start: 48, width: 24 },
      { name: 'Mail::send BuktiBayar', kind: 'mail', depth: 1, start: 76, width: 20 },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW',
        forward: [
          'Input baru cicilan; Pembayaran::create sekarang ikut menyimpan field cicilan.',
          'JadwalCicilan::create adalah side-effect baru.',
        ],
        reverse: [
          'Input cicilan hilang; Pembayaran::create tidak lagi menyimpan field cicilan.',
          'Side-effect JadwalCicilan::create hilang.',
        ],
      },
      {
        step: 2, level: 'REVIEW', reverseLevel: 'BREAKING',
        forward: [
          'Input baru email; email BuktiBayar adalah side-effect baru.',
          'Response tambah field cicilan (aditif, status lunas tetap).',
        ],
        reverse: [
          'Email BuktiBayar hilang di AFTER.',
          'Field cicilan hilang dari response — client yang membacanya akan rusak.',
        ],
      },
    ],
    snapshot(stage, { total, metode, cicilan, email }) {
      const withCicilan = stage !== 'master';
      const req = { 'request.total': total, 'request.metode': metode };
      if (withCicilan) req['request.cicilan'] = cicilan;
      if (stage === 'after') req['request.email'] = email;
      const sides = {
        'PembayaranController::bayar': side(req),
        'Pembayaran::create': withCicilan
          ? side(
              { 'db.total': total, 'db.metode': metode, 'db.cicilan': cicilan },
              [`INSERT pembayaran total=${total} metode=${metode} cicilan=${cicilan}`],
            )
          : side(
              { 'db.total': total, 'db.metode': metode },
              [`INSERT pembayaran total=${total} metode=${metode}`],
            ),
      };
      if (withCicilan) {
        sides['JadwalCicilan::create'] = cicilan
          ? side({ 'db.bulan': cicilan }, [`INSERT jadwal_cicilan bulan=${cicilan}`])
          : side({ 'span.status': 'dilewati — cicilan kosong' });
      }
      if (stage === 'after') {
        sides['Mail::send BuktiBayar'] = side(
          { 'mail.to': email },
          [`EMAIL ${email} BuktiBayar`],
        );
      }
      return {
        response:
          stage === 'after' ? { status: 'lunas', cicilan } : { status: 'lunas' },
        sides,
      };
    },
  }),

  defineCase({
    id: 'case-dart', lang: 'Dart', title: 'Ongkir express',
    repo: 'case-dart', file: 'src/transaksi.dart',
    commits: [
      commit('80d1801', 'case ongkir', '24 Des 2026', 'after', 'Ongkir express sudah masuk.'),
      commit('634db16', 'awal', '24 Des 2026', 'master', 'Ongkir awal, belum ada express.'),
    ],
    branches: branches(
      [
        'Ongkir awal dari berat dan jarak saja.',
        'Opsi express sudah masuk, log ongkir belum ada.',
        'Express + log ongkir, sudah di-commit.',
        'Express + log ongkir, belum di-commit.',
      ],
      'feature/ongkir-express',
      'feature/ongkir-express · sudah commit',
    ),
    developCode:
      'int ongkir(int berat, int jarak, bool express) {\n' +
      '  return berat * 1000 + jarak * 500 + (express ? 15000 : 0);\n' +
      '}\n' +
      'int totalKirim(int berat, int jarak, bool express) => ongkir(berat, jarak, express);\n',
    inputs: [
      { name: 'berat', type: 'number', def: 2 },
      { name: 'jarak', type: 'number', def: 10 },
      { name: 'express', type: 'boolean', def: true, since: 'develop' },
    ],
    spanDefs: [
      { name: 'totalKirim', kind: 'function', depth: 0, start: 0, width: 100 },
      { name: 'ongkir', kind: 'function', depth: 1, start: 8, width: 58 },
      { name: 'print INSERT log_ongkir', kind: 'log', depth: 1, start: 70, width: 24 },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW',
        forward: [
          'Signature ongkir & totalKirim tambah parameter express.',
          'Express menambah ongkir 15000 untuk input yang sama.',
        ],
        reverse: [
          'Signature ongkir & totalKirim kehilangan parameter express.',
          'Opsi express hilang — ongkir kembali dari berat dan jarak saja.',
        ],
      },
      {
        step: 2, level: 'REVIEW',
        forward: ['Log INSERT log_ongkir baru muncul di AFTER.'],
        reverse: ['Log INSERT log_ongkir hilang di AFTER.'],
      },
    ],
    snapshot(stage, { berat, jarak, express }) {
      const dasar = berat * 1000 + jarak * 500;
      const withExpress = stage !== 'master';
      const out = withExpress ? dasar + (express ? 15000 : 0) : dasar;
      const sides = {
        totalKirim: side({
          'fn.params': withExpress
            ? `berat=${berat}, jarak=${jarak}, express=${express}`
            : `berat=${berat}, jarak=${jarak}`,
          'fn.return': out,
        }),
        ongkir: side({
          'ongkir.rumus': withExpress
            ? `${berat}*1000 + ${jarak}*500${express ? ' + 15000' : ''}`
            : `${berat}*1000 + ${jarak}*500`,
          'fn.return': out,
        }),
      };
      if (stage === 'after') {
        sides['print INSERT log_ongkir'] = side(
          {},
          [`INSERT log_ongkir ${berat} ${jarak} express=${express}`],
        );
      }
      return { response: { ongkir: out }, sides };
    },
  }),

  defineCase({
    id: 'case-vibe-code', lang: 'JavaScript', title: 'Transaksi kode promo',
    repo: 'case-vibe-code', file: 'src/transaksi.js',
    commits: [
      commit('da99731', 'Awal: transaksi + diskon', '24 Des 2026', 'master', 'Satu-satunya commit; kode promo masih di working tree.'),
    ],
    branches: branches(
      [
        'Transaksi awal, belum ada kode promo.',
        'Kode promo sudah memotong total, log diskon/kupon/email belum ada.',
        'Kode promo + log/kupon/email, sudah di-commit.',
        'Kode promo + log/kupon/email, belum di-commit.',
      ],
      'feature/kode-promo',
      'feature/kode-promo · sudah commit',
    ),
    developCode:
      'function diskon(total, persen, kodePromo) {\n' +
      '  const hasil = total - (total * persen) / 100;\n' +
      '  return kodePromo ? hasil - 5000 : hasil;\n' +
      '}\n' +
      'async function transaksi(input) {\n' +
      '  const total = diskon(input.total, input.persen, input.kodePromo);\n' +
      "  const t = await db.insert('transaksi', { total });\n" +
      "  await db.update('produk', { id: input.produk_id }, { stok: '-qty' });\n" +
      '  return { id: t.id, total };\n' +
      '}\n',
    inputs: [
      { name: 'total', type: 'number', def: 200000 },
      { name: 'persen', type: 'number', def: 10 },
      { name: 'kodePromo', type: 'text', def: 'HEMAT', since: 'develop' },
      { name: 'produk_id', type: 'number', def: 7 },
      { name: 'email', type: 'email', def: 'budi@example.com', since: 'after' },
    ],
    spanDefs: [
      { name: 'transaksi', kind: 'function', depth: 0, start: 0, width: 100 },
      { name: 'diskon', kind: 'function', depth: 1, start: 5, width: 34 },
      { name: "db.insert('log_diskon')", kind: 'db', depth: 2, start: 10, width: 20 },
      { name: "db.delete('kupon')", kind: 'db', depth: 2, start: 32, width: 16 },
      { name: "db.insert('transaksi')", kind: 'db', depth: 1, start: 52, width: 20 },
      { name: "db.update('produk')", kind: 'db', depth: 1, start: 74, width: 12 },
      { name: 'mail.send', kind: 'mail', depth: 1, start: 88, width: 10 },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW',
        forward: [
          'Signature diskon tambah parameter kodePromo; promo memotong lagi 5000.',
          'Bentuk response sama: id + total, tapi nilai total berubah bila ada promo.',
        ],
        reverse: [
          'Signature diskon kehilangan parameter kodePromo; potongan promo 5000 hilang.',
          'Bentuk response sama: id + total, tapi nilai total berubah bila ada promo.',
        ],
      },
      {
        step: 2, level: 'REVIEW',
        forward: ['Side-effect baru: insert log_diskon, delete kupon terpakai, email transaksi.'],
        reverse: ['Side-effect hilang: insert log_diskon, delete kupon terpakai, email transaksi.'],
      },
    ],
    snapshot(stage, { total, persen, kodePromo, produk_id, email }) {
      const hasil = total - (total * persen) / 100;
      const withPromo = stage !== 'master';
      const out = withPromo && kodePromo ? hasil - 5000 : hasil;
      const sides = {
        transaksi: side({
          'input.total': total,
          'input.persen': persen,
          ...(withPromo ? { 'input.kodePromo': kodePromo || '(kosong)' } : {}),
          'fn.return.total': out,
        }),
        diskon: side({
          'fn.params': withPromo
            ? `total=${total}, persen=${persen}, kodePromo=${kodePromo || '(kosong)'}`
            : `total=${total}, persen=${persen}`,
          'fn.return': out,
        }),
        "db.insert('transaksi')": side(
          { 'db.table': 'transaksi', 'db.total': out },
          [`INSERT transaksi total=${out}`],
        ),
        "db.update('produk')": side(
          { 'db.table': 'produk', 'db.id': produk_id, 'db.stok': '-qty' },
          [`UPDATE produk id=${produk_id} stok=-qty`],
        ),
      };
      if (stage === 'after') {
        sides["db.insert('log_diskon')"] = side(
          { 'db.table': 'log_diskon' },
          [`INSERT log_diskon total=${total} persen=${persen} kodePromo=${kodePromo || 'null'}`],
        );
        sides["db.delete('kupon')"] = kodePromo
          ? side({ 'db.table': 'kupon', 'db.kode': kodePromo }, [`DELETE kupon kode=${kodePromo}`])
          : side({ 'span.status': 'dilewati — tidak ada kodePromo' });
        sides['mail.send'] = side(
          { 'mail.to': email },
          [`EMAIL ${email} "Transaksi berhasil"`],
        );
      }
      return { response: { id: '(id transaksi)', total: out }, sides };
    },
  }),

  defineCase({
    id: 'case-typescript', lang: 'TypeScript', title: 'Checkout pajak 11%',
    repo: 'case-typescript', file: 'src/checkout.ts',
    commits: [
      commit('ce1e1ac', 'case checkout', '24 Des 2026', 'after', 'Checkout pajak 11% sudah masuk.'),
      commit('593cbe5', 'awal', '24 Des 2026', 'master', 'Checkout awal sebelum pajak 11%.'),
    ],
    responseStatus: 201,
    branches: branches(
      [
        'Checkout awal, output-nya total.',
        'Pajak 11% sudah dihitung, output masih bernama total.',
        'Pajak + total diganti grand_total, sudah di-commit.',
        'Pajak + total diganti grand_total, belum di-commit.',
      ],
      'feature/pajak-checkout',
      'feature/pajak-checkout · sudah commit',
    ),
    developCode:
      'interface Item { harga: number; qty: number; }\n\n' +
      'export function subtotal(items: Item[]): number {\n' +
      '  let total = 0;\n' +
      '  items.forEach((item) => { total += item.harga * item.qty; });\n' +
      '  return total;\n' +
      '}\n\n' +
      "app.post('/checkout', async (req, res) => {\n" +
      '  const sub = subtotal(req.body.items);\n' +
      '  const pajak = sub * 11 / 100;\n' +
      '  const total = sub + pajak;\n' +
      "  await db.insert('orders', { total, pajak });\n" +
      '  res.status(201).json({ total, pajak });\n' +
      '});\n',
    inputs: [
      { name: 'harga', type: 'number', def: 100000, hint: 'items[0].harga' },
      { name: 'qty', type: 'number', def: 2, hint: 'items[0].qty' },
    ],
    spanDefs: [
      { name: 'POST /checkout', kind: 'endpoint', depth: 0, start: 0, width: 100 },
      { name: 'subtotal', kind: 'function', depth: 1, start: 6, width: 34 },
      { name: "db.insert('orders')", kind: 'db', depth: 1, start: 46, width: 30 },
      { name: 'res.status(201).json', kind: 'endpoint', depth: 1, start: 80, width: 17 },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW', reverseLevel: 'BREAKING',
        forward: [
          'Pajak 11% mulai dihitung dan field pajak baru muncul, tapi output masih bernama total.',
          'Total bayar naik 11% karena pajak; status tetap 201.',
        ],
        reverse: [
          'Field pajak hilang dari response dan insert orders — client yang membacanya akan rusak.',
          'Pajak 11% tidak lagi dihitung; total bayar turun.',
        ],
      },
      {
        step: 2, level: 'BREAKING',
        forward: [
          'Field response total hilang, diganti subtotal + pajak + grand_total — client lama yang baca total akan rusak.',
          'Kolom insert orders berubah dari total menjadi subtotal, pajak, grand_total.',
        ],
        reverse: [
          'Field response subtotal + grand_total hilang, kembali ke total — client yang baca grand_total akan rusak.',
          'Kolom insert orders kembali dari subtotal/pajak/grand_total menjadi total + pajak.',
        ],
      },
    ],
    snapshot(stage, { harga, qty }) {
      const sub = harga * qty;
      const pajak = (sub * 11) / 100;
      const grand = sub + pajak;
      const byStage = {
        master: {
          response: { total: sub },
          insert: side(
            { 'db.table': 'orders', 'db.total': sub },
            [`INSERT orders total=${sub}`],
          ),
          fields: 'total',
        },
        develop: {
          response: { total: grand, pajak },
          insert: side(
            { 'db.table': 'orders', 'db.total': grand, 'db.pajak': pajak },
            [`INSERT orders total=${grand} pajak=${pajak}`],
          ),
          fields: 'total, pajak',
        },
        after: {
          response: { subtotal: sub, pajak, grand_total: grand },
          insert: side(
            {
              'db.table': 'orders',
              'db.subtotal': sub,
              'db.pajak': pajak,
              'db.grand_total': grand,
            },
            [`INSERT orders subtotal=${sub} pajak=${pajak} grand_total=${grand}`],
          ),
          fields: 'subtotal, pajak, grand_total',
        },
      }[stage];
      return {
        response: byStage.response,
        sides: {
          'POST /checkout': side({
            'http.method': 'POST',
            'http.route': '/checkout',
            'http.status': 201,
          }),
          subtotal: side({
            'fn.params': `items=[{harga:${harga}, qty:${qty}}]`,
            'fn.return': sub,
          }),
          "db.insert('orders')": byStage.insert,
          'res.status(201).json': side({
            'http.status': 201,
            'response.fields': byStage.fields,
          }),
        },
      };
    },
  }),
  defineCase({
    id: 'case-core-modul', lang: 'JavaScript · Core', title: 'Core pricing dipakai order + promo + invoice',
    repo: 'case-core-modul', file: 'core/pricing.js ← modules/order.js + modules/promo.js (sejajar) → modules/invoice.js → api.js',
    commits: [
      commit('0f0c497', 'Invoice memakai order dan promo sejajar', '25 Des 2026', 'master', 'HEAD: invoice memanggil order + promo sejajar; core pricing belum berubah.'),
      commit('0e14533', 'Modul promo memakai core pricing', '25 Des 2026', 'master', 'Promo ditambah sebagai pemanggil langsung kedua; core pricing belum berubah.'),
      commit('dae4f0d', 'Awal: core pricing dipakai order invoice api', '25 Des 2026', 'master', 'Core pricing dipakai order/invoice/api.'),
    ],
    branches: branches(
      [
        'Core hitungDiskon(total, persen) dipakai order/invoice/api.',
        'Core berubah jadi hitungDiskon(total, persen, kodePromo); modul pemanggil belum diubah.',
        'Core tambah INSERT log_diskon + DELETE kupon, sudah commit; pemanggil tetap belum meneruskan kodePromo.',
        'Core tambah INSERT log_diskon + DELETE kupon, belum commit; pemanggil tetap belum meneruskan kodePromo.',
      ],
      'feature/core-pricing-promo',
      'feature/core-pricing-promo · sudah commit',
    ),
    developCode:
      'export function hitungDiskon(total, persen, kodePromo) {\n' +
      "  return total * persen / 100 + (kodePromo === 'HEMAT' ? 5000 : 0);\n" +
      '}\n' +
      '// modules/order.js TIDAK berubah: return total - hitungDiskon(total, persen);\n',
    inputs: [
      { name: 'total', type: 'number', def: 200000 },
      { name: 'persen', type: 'number', def: 15 },
      { name: 'kodePromo', type: 'text', def: 'HEMAT', since: 'develop' },
    ],
    // 12 span seperti sidebar: subtree core muncul di bawah tiap pemanggil
    // langsung (order & promo sejajar), bukan satu rantai saja.
    spanDefs: [
      { name: 'POST /api/invoice (api.js)', kind: 'endpoint', depth: 0, start: 0, width: 100, relation: 'berantai', status: 'TERDAMPAK' },
      { name: 'modules/invoice.js::buatInvoice', kind: 'function', depth: 1, start: 3, width: 94, relation: 'berantai', status: 'TERDAMPAK' },
      { name: 'modules/order.js::buatOrder', kind: 'function', depth: 2, start: 6, width: 44, relation: 'langsung', status: 'TERDAMPAK' },
      { name: 'core/pricing.js::hitungDiskon', kind: 'function', depth: 3, start: 9, width: 38, status: 'BERUBAH' },
      { name: 'INSERT log_diskon', sideKey: "db.insert('log_diskon')", kind: 'db', depth: 4, start: 24, width: 16, status: 'BARU' },
      { name: 'DELETE kupon', sideKey: "db.delete('kupon')", kind: 'db', depth: 4, start: 38, width: 10, status: 'BARU' },
      { name: 'return', sideKey: 'return-order', kind: 'return', depth: 3, start: 44, width: 6, status: 'BERUBAH' },
      { name: 'modules/promo.js::buatPromo', kind: 'function', depth: 2, start: 52, width: 45, relation: 'langsung', status: 'TERDAMPAK' },
      { name: 'core/pricing.js::hitungDiskon', kind: 'function', depth: 3, start: 55, width: 42, status: 'BERUBAH' },
      { name: 'INSERT log_diskon', sideKey: "db.insert('log_diskon')", kind: 'db', depth: 4, start: 72, width: 15, status: 'BARU' },
      { name: 'DELETE kupon', sideKey: "db.delete('kupon')", kind: 'db', depth: 4, start: 86, width: 9, status: 'BARU' },
      { name: 'return', sideKey: 'return-promo', kind: 'return', depth: 3, start: 93, width: 6, status: 'BERUBAH' },
    ],
    changes: [
      {
        step: 1, level: 'REVIEW',
        forward: [
          'Signature core/pricing.js::hitungDiskon berubah (total, persen → total, persen, kodePromo), semua pemanggil harus dicek.',
          'Terdampak lintas modul: modules/order.js::buatOrder dan modules/promo.js::buatPromo pemanggil langsung setara (sejajar), modules/invoice.js::buatInvoice berantai, POST /api/invoice endpoint terdampak — file pemanggilnya tidak ikut berubah.',
          'Input wajib baru kodePromo belum diteruskan modules/order.js::buatOrder, promo HEMAT belum mengurangi total.',
        ],
        reverse: [
          'Signature core/pricing.js::hitungDiskon kembali (total, persen, kodePromo → total, persen); pemanggil lintas modul order/invoice/api harus dicek lagi.',
          'kodePromo tidak lagi dibutuhkan core.',
        ],
      },
      {
        step: 2, level: 'REVIEW',
        forward: [
          'Efek samping baru di core: INSERT log_diskon dan DELETE kupon — bukan return, tapi tetap terjadi saat function core dijalankan dari modul mana pun.',
        ],
        reverse: ['Efek samping INSERT log_diskon dan DELETE kupon di core hilang.'],
      },
    ],
    snapshot(stage, { total, persen, kodePromo }) {
      const coreBaru = stage !== 'master';
      const diskon = total * persen / 100;
      const hasil = total - diskon;
      const sides = {
        'POST /api/invoice (api.js)': side({
          'http.method': 'POST',
          'http.route': '/api/invoice',
          'dampak': coreBaru ? 'endpoint TERDAMPAK berantai dari core' : 'tidak terdampak',
          'response.total': hasil,
        }),
        'modules/invoice.js::buatInvoice': side({
          'fn.params': `total=${total}, persen=${persen}`,
          'call': `buatOrder(${total}, ${persen})`,
          'dampak': coreBaru ? 'terdampak berantai via modules/order.js::buatOrder' : 'tidak terdampak',
          'fn.return': hasil,
        }),
        'modules/order.js::buatOrder': side({
          'fn.params': `total=${total}, persen=${persen}`,
          'call': `hitungDiskon(${total}, ${persen})`,
          'dampak': coreBaru
            ? 'pemanggil langsung core — kodePromo belum diteruskan'
            : 'pemanggil langsung core',
          'fn.return': hasil,
        }),
        'modules/promo.js::buatPromo': side({
          'fn.params': `total=${total}, persen=${persen}`,
          'call': `hitungDiskon(${total}, ${persen})`,
          'dampak': coreBaru
            ? 'pemanggil langsung core — setara/sejajar dengan buatOrder, kodePromo belum diteruskan'
            : 'pemanggil langsung core — setara/sejajar dengan buatOrder',
          'fn.return': diskon,
        }),
        'return-order': side({ 'fn.return': hasil, 'dampak': coreBaru ? 'total sama, kodePromo belum diteruskan' : 'total awal' }),
        'return-promo': side({ 'fn.return': diskon, 'dampak': coreBaru ? 'diskon sama, kodePromo belum diteruskan' : 'diskon awal' }),
        'core/pricing.js::hitungDiskon': side({
          'fn.params': coreBaru
            ? `total=${total}, persen=${persen}, kodePromo=undefined (input diminta ${kodePromo})`
            : `total=${total}, persen=${persen}`,
          'diskon.rumus': coreBaru
            ? `${total} * ${persen} / 100 + (undefined === 'HEMAT' ? 5000 : 0)`
            : `${total} * ${persen} / 100`,
          'fn.return': diskon,
        }),
      };
      if (stage === 'after') {
        sides["db.insert('log_diskon')"] = side(
          { 'db.table': 'log_diskon', 'db.total': total, 'db.persen': persen, 'db.kodePromo': 'undefined', 'db.diskon': diskon },
          [`INSERT log_diskon total=${total} persen=${persen} kodePromo=undefined diskon=${diskon}`],
        );
        sides["db.delete('kupon')"] = side(
          { 'db.table': 'kupon', 'db.kode': 'undefined', 'span.status': 'tidak jalan: kodePromo belum diteruskan' },
          [],
        );
      }
      return {
        response: coreBaru
          ? { total: hasil, kodePromo: 'belum diteruskan modules/order.js::buatOrder' }
          : { total: hasil },
        sides,
      };
    },
  }),
];

const LANG_CASE_DEFS = [{ id:'case-python', lang:'Python', title:'Harga member + log', repo:'case-python', file:'src/harga.py', commits:[commit('7c1b2ac', 'Python: log harga', '25 Des 2026', 'after', 'Harga member + log.'),commit('87730b6', 'Python: parameter baru', '25 Des 2026', 'develop', 'Harga member + log.'),commit('fa1ac77', 'Awal: Harga member + log', '25 Des 2026', 'master', 'Harga member + log.')], masterCode:'def hitung_harga(total, persen):\n    return total - total * persen / 100\n', developCode:'def hitung_harga(total, persen, member):\n    diskon = total * persen / 100 + (5000 if member else 0)\n    return total - diskon\n', afterCode:"def hitung_harga(total, persen, member):\n    diskon = total * persen / 100 + (5000 if member else 0)\n    db.insert('log_harga', {'total': total, 'diskon': diskon})\n    return total - diskon\n" },
{ id:'case-go', lang:'Go', title:'Harga grosir + log', repo:'case-go', file:'harga.go', commits:[commit('39c0ea2', 'Go: log harga', '25 Des 2026', 'after', 'Harga grosir + log.'),commit('1a0c6d1', 'Go: parameter baru', '25 Des 2026', 'develop', 'Harga grosir + log.'),commit('faf5aca', 'Awal: Harga grosir + log', '25 Des 2026', 'master', 'Harga grosir + log.')], masterCode:'package main\nfunc HitungHarga(total int, persen int) int { return total - total*persen/100 }\n', developCode:'package main\nfunc HitungHarga(total int, persen int, grosir bool) int { d:=total*persen/100; if grosir { d+=5000 }; return total-d }\n', afterCode:'package main\nfunc HitungHarga(total int, persen int, grosir bool) int { d:=total*persen/100; if grosir { d+=5000 }; dbInsert("log_harga", total, d); return total-d }\n' },
{ id:'case-java', lang:'Java', title:'Harga loyalitas + log', repo:'case-java', file:'src/Harga.java', commits:[commit('c451376', 'Java: log harga', '25 Des 2026', 'after', 'Harga loyalitas + log.'),commit('0c6983c', 'Java: parameter baru', '25 Des 2026', 'develop', 'Harga loyalitas + log.'),commit('7deac40', 'Awal: Harga loyalitas + log', '25 Des 2026', 'master', 'Harga loyalitas + log.')], masterCode:'class Harga { int hitungHarga(int total,int persen){ return total-total*persen/100; } }\n', developCode:'class Harga { int hitungHarga(int total,int persen,boolean loyal){ int d=total*persen/100+(loyal?5000:0); return total-d; } }\n', afterCode:'class Harga { int hitungHarga(int total,int persen,boolean loyal){ int d=total*persen/100+(loyal?5000:0); db.insert("log_harga", total, d); return total-d; } }\n' },
{ id:'case-csharp', lang:'C#', title:'Harga premium + log', repo:'case-csharp', file:'Harga.cs', commits:[commit('9e3f5bb', 'C#: log harga', '25 Des 2026', 'after', 'Harga premium + log.'),commit('d306c28', 'C#: parameter baru', '25 Des 2026', 'develop', 'Harga premium + log.'),commit('dfc51bb', 'Awal: Harga premium + log', '25 Des 2026', 'master', 'Harga premium + log.')], masterCode:'class Harga { int HitungHarga(int total,int persen){ return total-total*persen/100; } }\n', developCode:'class Harga { int HitungHarga(int total,int persen,bool premium){ int d=total*persen/100+(premium?5000:0); return total-d; } }\n', afterCode:'class Harga { int HitungHarga(int total,int persen,bool premium){ int d=total*persen/100+(premium?5000:0); Db.Insert("log_harga", total, d); return total-d; } }\n' },
{ id:'case-ruby', lang:'Ruby', title:'Harga langganan + log', repo:'case-ruby', file:'harga.rb', commits:[commit('4987885', 'Ruby: log harga', '25 Des 2026', 'after', 'Harga langganan + log.'),commit('b534707', 'Ruby: parameter baru', '25 Des 2026', 'develop', 'Harga langganan + log.'),commit('53a6cb7', 'Awal: Harga langganan + log', '25 Des 2026', 'master', 'Harga langganan + log.')], masterCode:'def hitung_harga(total, persen)\n  total - total * persen / 100\nend\n', developCode:'def hitung_harga(total, persen, langganan)\n  diskon = total * persen / 100 + (langganan ? 5000 : 0)\n  total - diskon\nend\n', afterCode:"def hitung_harga(total, persen, langganan)\n  diskon = total * persen / 100 + (langganan ? 5000 : 0)\n  db.insert('log_harga', total: total, diskon: diskon)\n  total - diskon\nend\n" },
{ id:'case-kotlin', lang:'Kotlin', title:'Harga aplikasi + log', repo:'case-kotlin', file:'src/Harga.kt', commits:[commit('55f8515', 'Kotlin: log harga', '25 Des 2026', 'after', 'Harga aplikasi + log.'),commit('40a3006', 'Kotlin: parameter baru', '25 Des 2026', 'develop', 'Harga aplikasi + log.'),commit('d33c6e4', 'Awal: Harga aplikasi + log', '25 Des 2026', 'master', 'Harga aplikasi + log.')], masterCode:'fun hitungHarga(total: Int, persen: Int): Int = total - total * persen / 100\n', developCode:'fun hitungHarga(total: Int, persen: Int, aplikasi: Boolean): Int { val d = total * persen / 100 + if (aplikasi) 5000 else 0; return total - d }\n', afterCode:'fun hitungHarga(total: Int, persen: Int, aplikasi: Boolean): Int { val d = total * persen / 100 + if (aplikasi) 5000 else 0; db.insert("log_harga", total, d); return total - d }\n' },
{ id:'case-swift', lang:'Swift', title:'Harga Apple Pay + log', repo:'case-swift', file:'Harga.swift', commits:[commit('ef6dfc5', 'Swift: log harga', '25 Des 2026', 'after', 'Harga Apple Pay + log.'),commit('3aa615a', 'Swift: parameter baru', '25 Des 2026', 'develop', 'Harga Apple Pay + log.'),commit('7b50d07', 'Awal: Harga Apple Pay + log', '25 Des 2026', 'master', 'Harga Apple Pay + log.')], masterCode:'func hitungHarga(total: Int, persen: Int) -> Int { total - total * persen / 100 }\n', developCode:'func hitungHarga(total: Int, persen: Int, applePay: Bool) -> Int { let d = total * persen / 100 + (applePay ? 5000 : 0); return total - d }\n', afterCode:'func hitungHarga(total: Int, persen: Int, applePay: Bool) -> Int { let d = total * persen / 100 + (applePay ? 5000 : 0); db.insert("log_harga", total, d); return total - d }\n' },
{ id:'case-c', lang:'C', title:'Harga tunai + log', repo:'case-c', file:'harga.c', commits:[commit('84deec7', 'C: log harga', '25 Des 2026', 'after', 'Harga tunai + log.'),commit('bedb5ef', 'C: parameter baru', '25 Des 2026', 'develop', 'Harga tunai + log.'),commit('8d28664', 'Awal: Harga tunai + log', '25 Des 2026', 'master', 'Harga tunai + log.')], masterCode:'int hitung_harga(int total,int persen){ return total-total*persen/100; }\n', developCode:'int hitung_harga(int total,int persen,int tunai){ int d=total*persen/100+(tunai?5000:0); return total-d; }\n', afterCode:'int hitung_harga(int total,int persen,int tunai){ int d=total*persen/100+(tunai?5000:0); db_insert("log_harga",total,d); return total-d; }\n' },
{ id:'case-cpp', lang:'C++', title:'Harga kartu + log', repo:'case-cpp', file:'harga.cpp', commits:[commit('06d3947', 'C++: log harga', '25 Des 2026', 'after', 'Harga kartu + log.'),commit('69f034d', 'C++: parameter baru', '25 Des 2026', 'develop', 'Harga kartu + log.'),commit('93aeeae', 'Awal: Harga kartu + log', '25 Des 2026', 'master', 'Harga kartu + log.')], masterCode:'int hitungHarga(int total,int persen){ return total-total*persen/100; }\n', developCode:'int hitungHarga(int total,int persen,bool kartu){ int d=total*persen/100+(kartu?5000:0); return total-d; }\n', afterCode:'int hitungHarga(int total,int persen,bool kartu){ int d=total*persen/100+(kartu?5000:0); db.insert("log_harga",total,d); return total-d; }\n' },
{ id:'case-bash', lang:'Bash', title:'Harga script + log', repo:'case-bash', file:'harga.sh', commits:[commit('bd59f91', 'Bash: log harga', '25 Des 2026', 'after', 'Harga script + log.'),commit('e48eb8c', 'Bash: parameter baru', '25 Des 2026', 'develop', 'Harga script + log.'),commit('f70a0fe', 'Awal: Harga script + log', '25 Des 2026', 'master', 'Harga script + log.')], masterCode:'hitung_harga(){ echo $(( $1 - $1 * $2 / 100 )); }\n', developCode:'hitung_harga(){ d=$(( $1 * $2 / 100 )); [ "$3" = true ] && d=$((d+5000)); echo $(( $1-d )); }\n', afterCode:'hitung_harga(){ d=$(( $1 * $2 / 100 )); [ "$3" = true ] && d=$((d+5000)); db_insert log_harga "$1" "$d"; echo $(( $1-d )); }\n' },
{ id:'case-elixir', lang:'Elixir', title:'Harga member + log', repo:'case-elixir', file:'lib/harga.ex', commits:[commit('67ba76d', 'Elixir: log harga', '25 Des 2026', 'after', 'Harga member + log.'),commit('01920cf', 'Elixir: parameter baru', '25 Des 2026', 'develop', 'Harga member + log.'),commit('a63441a', 'Awal: Harga member + log', '25 Des 2026', 'master', 'Harga member + log.')], masterCode:'defmodule Harga do\n  def hitung_harga(total, persen), do: total - div(total * persen, 100)\nend\n', developCode:'defmodule Harga do\n  def hitung_harga(total, persen, member) do\n    diskon = div(total * persen, 100) + if(member, do: 5000, else: 0)\n    total - diskon\n  end\nend\n', afterCode:'defmodule Harga do\n  def hitung_harga(total, persen, member) do\n    diskon = div(total * persen, 100) + if(member, do: 5000, else: 0)\n    Db.insert("log_harga", total, diskon)\n    total - diskon\n  end\nend\n' },
{ id:'case-elm', lang:'Elm', title:'Harga promo + log', repo:'case-elm', file:'src/Harga.elm', commits:[commit('ab5b9eb', 'Elm: log harga', '25 Des 2026', 'after', 'Harga promo + log.'),commit('4836a18', 'Elm: parameter baru', '25 Des 2026', 'develop', 'Harga promo + log.'),commit('0ad2f23', 'Awal: Harga promo + log', '25 Des 2026', 'master', 'Harga promo + log.')], masterCode:'hitungHarga total persen = total - total * persen // 100\n', developCode:'hitungHarga total persen promo = total - (total * persen // 100 + if promo then 5000 else 0)\n', afterCode:'hitungHarga total persen promo = let diskon = total * persen // 100 + if promo then 5000 else 0 in logHarga total diskon (total - diskon)\n' },
{ id:'case-lua', lang:'Lua', title:'Harga guild + log', repo:'case-lua', file:'harga.lua', commits:[commit('c2eef5d', 'Lua: log harga', '25 Des 2026', 'after', 'Harga guild + log.'),commit('661e559', 'Lua: parameter baru', '25 Des 2026', 'develop', 'Harga guild + log.'),commit('1fae65a', 'Awal: Harga guild + log', '25 Des 2026', 'master', 'Harga guild + log.')], masterCode:'function hitung_harga(total, persen) return total - total * persen / 100 end\n', developCode:'function hitung_harga(total, persen, guild) local d = total * persen / 100 + (guild and 5000 or 0); return total - d end\n', afterCode:"function hitung_harga(total, persen, guild) local d = total * persen / 100 + (guild and 5000 or 0); db.insert('log_harga', total, d); return total - d end\n" },
{ id:'case-objc', lang:'Objective-C', title:'Harga iOS + log', repo:'case-objc', file:'Harga.m', commits:[commit('e70d1c3', 'Objective-C: log harga', '25 Des 2026', 'after', 'Harga iOS + log.'),commit('c55f155', 'Objective-C: parameter baru', '25 Des 2026', 'develop', 'Harga iOS + log.'),commit('2d9a3fc', 'Awal: Harga iOS + log', '25 Des 2026', 'master', 'Harga iOS + log.')], masterCode:'int hitungHarga(int total,int persen){ return total-total*persen/100; }\n', developCode:'int hitungHarga(int total,int persen,BOOL ios){ int d=total*persen/100+(ios?5000:0); return total-d; }\n', afterCode:'int hitungHarga(int total,int persen,BOOL ios){ int d=total*persen/100+(ios?5000:0); [Db insert:@"log_harga" total:total diskon:d]; return total-d; }\n' },
{ id:'case-ocaml', lang:'OCaml', title:'Harga kampus + log', repo:'case-ocaml', file:'harga.ml', commits:[commit('c306db9', 'OCaml: log harga', '25 Des 2026', 'after', 'Harga kampus + log.'),commit('48c48ab', 'OCaml: parameter baru', '25 Des 2026', 'develop', 'Harga kampus + log.'),commit('46c6c00', 'Awal: Harga kampus + log', '25 Des 2026', 'master', 'Harga kampus + log.')], masterCode:'let hitung_harga total persen = total - total * persen / 100\n', developCode:'let hitung_harga total persen kampus = total - (total * persen / 100 + if kampus then 5000 else 0)\n', afterCode:'let hitung_harga total persen kampus = let diskon = total * persen / 100 + if kampus then 5000 else 0 in Db.insert "log_harga" total diskon; total - diskon\n' },
{ id:'case-rescript', lang:'ReScript', title:'Harga web + log', repo:'case-rescript', file:'src/Harga.res', commits:[commit('4b21ba1', 'ReScript: log harga', '25 Des 2026', 'after', 'Harga web + log.'),commit('c4e2476', 'ReScript: parameter baru', '25 Des 2026', 'develop', 'Harga web + log.'),commit('8a8299b', 'Awal: Harga web + log', '25 Des 2026', 'master', 'Harga web + log.')], masterCode:'let hitungHarga = (total, persen) => total - total * persen / 100\n', developCode:'let hitungHarga = (total, persen, web) => total - (total * persen / 100 + if web {5000} else {0})\n', afterCode:'let hitungHarga = (total, persen, web) => { let diskon = total * persen / 100 + if web {5000} else {0}; Db.insert("log_harga", total, diskon); total - diskon }\n' },
{ id:'case-scala', lang:'Scala', title:'Harga enterprise + log', repo:'case-scala', file:'src/Harga.scala', commits:[commit('edbe869', 'Scala: log harga', '25 Des 2026', 'after', 'Harga enterprise + log.'),commit('e96db59', 'Scala: parameter baru', '25 Des 2026', 'develop', 'Harga enterprise + log.'),commit('3f28c4f', 'Awal: Harga enterprise + log', '25 Des 2026', 'master', 'Harga enterprise + log.')], masterCode:'def hitungHarga(total: Int, persen: Int): Int = total - total * persen / 100\n', developCode:'def hitungHarga(total: Int, persen: Int, enterprise: Boolean): Int = total - (total * persen / 100 + (if (enterprise) 5000 else 0))\n', afterCode:'def hitungHarga(total: Int, persen: Int, enterprise: Boolean): Int = { val d = total * persen / 100 + (if (enterprise) 5000 else 0); db.insert("log_harga", total, d); total - d }\n' },
{ id:'case-solidity', lang:'Solidity', title:'Harga token + event', repo:'case-solidity', file:'contracts/Harga.sol', commits:[commit('ad4d0b7', 'Solidity: log harga', '25 Des 2026', 'after', 'Harga token + event.'),commit('388a995', 'Solidity: parameter baru', '25 Des 2026', 'develop', 'Harga token + event.'),commit('74d74a0', 'Awal: Harga token + event', '25 Des 2026', 'master', 'Harga token + event.')], masterCode:'contract Harga { function hitungHarga(uint total,uint persen) public pure returns(uint){ return total-total*persen/100; } }\n', developCode:'contract Harga { function hitungHarga(uint total,uint persen,bool token) public pure returns(uint){ uint d=total*persen/100+(token?5000:0); return total-d; } }\n', afterCode:'contract Harga { event LogHarga(uint total,uint diskon); function hitungHarga(uint total,uint persen,bool token) public returns(uint){ uint d=total*persen/100+(token?5000:0); emit LogHarga(total,d); return total-d; } }\n' },
{ id:'case-vue', lang:'Vue', title:'Harga checkout + log', repo:'case-vue', file:'src/Harga.vue', commits:[commit('3e0c586', 'Vue: log harga', '25 Des 2026', 'after', 'Harga checkout + log.'),commit('8266c89', 'Vue: parameter baru', '25 Des 2026', 'develop', 'Harga checkout + log.'),commit('306dd99', 'Awal: Harga checkout + log', '25 Des 2026', 'master', 'Harga checkout + log.')], masterCode:'<script setup>\nconst hitungHarga = (total, persen) => total - total * persen / 100\n</script>\n', developCode:'<script setup>\nconst hitungHarga = (total, persen, checkout) => total - (total * persen / 100 + (checkout ? 5000 : 0))\n</script>\n', afterCode:"<script setup>\nconst hitungHarga = (total, persen, checkout) => { const diskon = total * persen / 100 + (checkout ? 5000 : 0); db.insert('log_harga', { total, diskon }); return total - diskon }\n</script>\n" },
{ id:'case-zig', lang:'Zig', title:'Harga native + log', repo:'case-zig', file:'src/harga.zig', commits:[commit('11bf711', 'Zig: log harga', '25 Des 2026', 'after', 'Harga native + log.'),commit('6d695ee', 'Zig: parameter baru', '25 Des 2026', 'develop', 'Harga native + log.'),commit('9542bd9', 'Awal: Harga native + log', '25 Des 2026', 'master', 'Harga native + log.')], masterCode:'pub fn hitungHarga(total: i32, persen: i32) i32 { return total - @divTrunc(total * persen, 100); }\n', developCode:'pub fn hitungHarga(total: i32, persen: i32, native: bool) i32 { const d = @divTrunc(total * persen, 100) + if (native) @as(i32,5000) else 0; return total - d; }\n', afterCode:'pub fn hitungHarga(total: i32, persen: i32, native: bool) i32 { const d = @divTrunc(total * persen, 100) + if (native) @as(i32,5000) else 0; dbInsert("log_harga", total, d); return total - d; }\n' }];
const langCase = (d) => defineCase({
  ...d,
  branches: branches([
    'Harga awal dari total dan persen saja.',
    'Parameter opsi baru masuk, log harga belum ada.',
    'Parameter opsi + log harga, sudah di-commit.',
    'Parameter opsi + log harga, belum di-commit.',
  ], 'feature/perubahan', 'feature/perubahan · sudah commit'),
  inputs: [
    { name: 'total', type: 'number', def: 200000 },
    { name: 'persen', type: 'number', def: 10 },
    { name: 'opsi', type: 'boolean', def: true, since: 'develop' },
  ],
  spanDefs: [
    { name: 'hitungHarga', kind: 'function', depth: 0, start: 0, width: 100 },
    { name: 'INSERT log_harga', kind: 'db', depth: 1, start: 62, width: 24 },
    { name: 'RETURN total', kind: 'return', depth: 1, start: 88, width: 10 },
  ],
  changes: [
    { step: 1, level: 'REVIEW',
      forward: ['Signature hitungHarga tambah parameter opsi.', 'Opsi aktif menambah potongan 5000 untuk input yang sama.'],
      reverse: ['Signature hitungHarga kehilangan parameter opsi.', 'Potongan opsi hilang.'] },
    { step: 2, level: 'REVIEW',
      forward: ['Side-effect baru: INSERT log_harga.'],
      reverse: ['Side-effect INSERT log_harga hilang.'] },
  ],
  snapshot(stage, { total, persen, opsi }) {
    const dasar = total * persen / 100;
    const diskon = stage === 'master' ? dasar : dasar + (opsi ? 5000 : 0);
    const out = total - diskon;
    const sides = {
      hitungHarga: side({
        'fn.params': stage === 'master' ? `total=${total}, persen=${persen}` : `total=${total}, persen=${persen}, opsi=${opsi}`,
        'diskon.rumus': stage === 'master' ? `${total} * ${persen} / 100` : `${total} * ${persen} / 100${opsi ? ' + 5000' : ''}`,
        'fn.return': out,
      }),
    };
    if (stage === 'after') sides['INSERT log_harga'] = side(
      { 'db.table': 'log_harga', 'db.total': total, 'db.diskon': diskon },
      [`INSERT log_harga total=${total} diskon=${diskon}`],
    );
    sides['RETURN total'] = side({ 'fn.return': out });
    return { response: { total: out, diskon }, sides };
  },
});

const FRAMEWORK_CASE_DEFS = [{ id:'case-express', lang:'Express', title:'Endpoint harga Express', repo:'case-express', file:'src/harga.js', commits:[commit('4472fab', 'Express: log harga', '25 Des 2026', 'after', 'Endpoint harga Express.'),commit('8ac1c7b', 'Express: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Express.'),commit('f1c893a', 'Awal: Endpoint harga Express', '25 Des 2026', 'master', 'Endpoint harga Express.')], masterCode:"const express=require('express'); const app=express();\napp.post('/api/harga',(req,res)=>{ const total=req.body.total; const persen=req.body.persen; res.json({total: total-total*persen/100}); });\n", developCode:"const express=require('express'); const app=express();\napp.post('/api/harga',(req,res)=>{ const total=req.body.total; const persen=req.body.persen; const opsi=req.body.opsi; res.json({total: total-(total*persen/100+(opsi?5000:0))}); });\n", afterCode:"const express=require('express'); const app=express();\napp.post('/api/harga',async(req,res)=>{ const total=req.body.total; const persen=req.body.persen; const opsi=req.body.opsi; const diskon=total*persen/100+(opsi?5000:0); await db.insert('log_harga',{total,diskon}); res.json({total: total-diskon}); });\n" },{ id:'case-fastapi', lang:'FastAPI', title:'Endpoint harga FastAPI', repo:'case-fastapi', file:'main.py', commits:[commit('a289a48', 'FastAPI: log harga', '25 Des 2026', 'after', 'Endpoint harga FastAPI.'),commit('b871cc2', 'FastAPI: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga FastAPI.'),commit('30b606e', 'Awal: Endpoint harga FastAPI', '25 Des 2026', 'master', 'Endpoint harga FastAPI.')], masterCode:"from fastapi import FastAPI\napp=FastAPI()\n@app.post('/api/harga')\ndef harga(total: int, persen: int):\n    return {'total': total-total*persen//100}\n", developCode:"from fastapi import FastAPI\napp=FastAPI()\n@app.post('/api/harga')\ndef harga(total: int, persen: int, opsi: bool):\n    return {'total': total-(total*persen//100+(5000 if opsi else 0))}\n", afterCode:"from fastapi import FastAPI\napp=FastAPI()\n@app.post('/api/harga')\ndef harga(total: int, persen: int, opsi: bool):\n    diskon=total*persen//100+(5000 if opsi else 0)\n    db.insert('log_harga', {'total': total, 'diskon': diskon})\n    return {'total': total-diskon}\n" },{ id:'case-flask', lang:'Flask', title:'Endpoint harga Flask', repo:'case-flask', file:'app.py', commits:[commit('6c66afd', 'Flask: log harga', '25 Des 2026', 'after', 'Endpoint harga Flask.'),commit('bd3cc4d', 'Flask: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Flask.'),commit('b6c9016', 'Awal: Endpoint harga Flask', '25 Des 2026', 'master', 'Endpoint harga Flask.')], masterCode:"from flask import Flask, request, jsonify\napp=Flask(__name__)\n@app.post('/api/harga')\ndef harga():\n    total=request.json['total']; persen=request.json['persen']\n    return jsonify(total=total-total*persen//100)\n", developCode:"from flask import Flask, request, jsonify\napp=Flask(__name__)\n@app.post('/api/harga')\ndef harga():\n    total=request.json['total']; persen=request.json['persen']; opsi=request.json['opsi']\n    return jsonify(total=total-(total*persen//100+(5000 if opsi else 0)))\n", afterCode:"from flask import Flask, request, jsonify\napp=Flask(__name__)\n@app.post('/api/harga')\ndef harga():\n    total=request.json['total']; persen=request.json['persen']; opsi=request.json['opsi']\n    diskon=total*persen//100+(5000 if opsi else 0)\n    db.insert('log_harga', {'total': total, 'diskon': diskon})\n    return jsonify(total=total-diskon)\n" },{ id:'case-gin', lang:'Gin', title:'Endpoint harga Gin', repo:'case-gin', file:'main.go', commits:[commit('5700fd6', 'Gin: log harga', '25 Des 2026', 'after', 'Endpoint harga Gin.'),commit('196c382', 'Gin: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Gin.'),commit('e023174', 'Awal: Endpoint harga Gin', '25 Des 2026', 'master', 'Endpoint harga Gin.')], masterCode:'package main\nfunc main(){ r:=gin.Default(); r.POST("/api/harga", func(c *gin.Context){ total:=c.GetInt("total"); persen:=c.GetInt("persen"); c.JSON(200, gin.H{"total": total-total*persen/100}) }) }\n', developCode:'package main\nfunc main(){ r:=gin.Default(); r.POST("/api/harga", func(c *gin.Context){ total:=c.GetInt("total"); persen:=c.GetInt("persen"); opsi:=c.GetBool("opsi"); d:=total*persen/100; if opsi { d+=5000 }; c.JSON(200, gin.H{"total": total-d}) }) }\n', afterCode:'package main\nfunc main(){ r:=gin.Default(); r.POST("/api/harga", func(c *gin.Context){ total:=c.GetInt("total"); persen:=c.GetInt("persen"); opsi:=c.GetBool("opsi"); d:=total*persen/100; if opsi { d+=5000 }; dbInsert("log_harga", total, d); c.JSON(200, gin.H{"total": total-d}) }) }\n' },{ id:'case-spring', lang:'Spring', title:'Endpoint harga Spring', repo:'case-spring', file:'src/HargaController.java', commits:[commit('7204ffb', 'Spring: log harga', '25 Des 2026', 'after', 'Endpoint harga Spring.'),commit('96b2bcf', 'Spring: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Spring.'),commit('5d20338', 'Awal: Endpoint harga Spring', '25 Des 2026', 'master', 'Endpoint harga Spring.')], masterCode:'@RestController class HargaController { @PostMapping("/api/harga") int harga(int total,int persen){ return total-total*persen/100; } }\n', developCode:'@RestController class HargaController { @PostMapping("/api/harga") int harga(int total,int persen,boolean opsi){ int d=total*persen/100+(opsi?5000:0); return total-d; } }\n', afterCode:'@RestController class HargaController { @PostMapping("/api/harga") int harga(int total,int persen,boolean opsi){ int d=total*persen/100+(opsi?5000:0); db.insert("log_harga",total,d); return total-d; } }\n' },{ id:'case-django', lang:'Django', title:'Endpoint harga Django', repo:'case-django', file:'harga/views.py', commits:[commit('9e60371', 'Django: log harga', '25 Des 2026', 'after', 'Endpoint harga Django.'),commit('9011935', 'Django: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Django.'),commit('5e95e24', 'Awal: Endpoint harga Django', '25 Des 2026', 'master', 'Endpoint harga Django.')], masterCode:"from django.http import JsonResponse\ndef harga(request):\n    total=int(request.POST['total']); persen=int(request.POST['persen'])\n    return JsonResponse({'total': total-total*persen//100})\n# urls: path('api/harga/', harga)\n", developCode:"from django.http import JsonResponse\ndef harga(request):\n    total=int(request.POST['total']); persen=int(request.POST['persen']); opsi=request.POST['opsi']=='true'\n    return JsonResponse({'total': total-(total*persen//100+(5000 if opsi else 0))})\n# urls: path('api/harga/', harga)\n", afterCode:"from django.http import JsonResponse\ndef harga(request):\n    total=int(request.POST['total']); persen=int(request.POST['persen']); opsi=request.POST['opsi']=='true'\n    diskon=total*persen//100+(5000 if opsi else 0)\n    LogHarga.objects.create(total=total, diskon=diskon)\n    return JsonResponse({'total': total-diskon})\n# urls: path('api/harga/', harga)\n" },{ id:'case-rails', lang:'Rails', title:'Endpoint harga Rails', repo:'case-rails', file:'app/controllers/harga_controller.rb', commits:[commit('4265938', 'Rails: log harga', '25 Des 2026', 'after', 'Endpoint harga Rails.'),commit('b793198', 'Rails: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Rails.'),commit('7abaed9', 'Awal: Endpoint harga Rails', '25 Des 2026', 'master', 'Endpoint harga Rails.')], masterCode:"class HargaController < ApplicationController\n  def create\n    total=params[:total].to_i; persen=params[:persen].to_i\n    render json: { total: total-total*persen/100 }\n  end\nend\n# routes: post '/api/harga', to: 'harga#create'\n", developCode:"class HargaController < ApplicationController\n  def create\n    total=params[:total].to_i; persen=params[:persen].to_i; opsi=params[:opsi]\n    render json: { total: total-(total*persen/100+(opsi ? 5000 : 0)) }\n  end\nend\n# routes: post '/api/harga', to: 'harga#create'\n", afterCode:"class HargaController < ApplicationController\n  def create\n    total=params[:total].to_i; persen=params[:persen].to_i; opsi=params[:opsi]\n    diskon=total*persen/100+(opsi ? 5000 : 0)\n    LogHarga.create!(total: total, diskon: diskon)\n    render json: { total: total-diskon }\n  end\nend\n# routes: post '/api/harga', to: 'harga#create'\n" },{ id:'case-nestjs', lang:'NestJS', title:'Endpoint harga NestJS', repo:'case-nestjs', file:'src/harga.controller.ts', commits:[commit('4c53b2b', 'NestJS: log harga', '25 Des 2026', 'after', 'Endpoint harga NestJS.'),commit('d4d5853', 'NestJS: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga NestJS.'),commit('9e0716d', 'Awal: Endpoint harga NestJS', '25 Des 2026', 'master', 'Endpoint harga NestJS.')], masterCode:"@Controller('api/harga') export class HargaController { @Post() harga(@Body('total') total:number,@Body('persen') persen:number){ return {total: total-total*persen/100}; } }\n", developCode:"@Controller('api/harga') export class HargaController { @Post() harga(@Body('total') total:number,@Body('persen') persen:number,@Body('opsi') opsi:boolean){ return {total: total-(total*persen/100+(opsi?5000:0))}; } }\n", afterCode:"@Controller('api/harga') export class HargaController { @Post() async harga(@Body('total') total:number,@Body('persen') persen:number,@Body('opsi') opsi:boolean){ const diskon=total*persen/100+(opsi?5000:0); await db.insert('log_harga',{total,diskon}); return {total: total-diskon}; } }\n" },{ id:'case-nextjs', lang:'Next.js', title:'Route handler harga Next.js', repo:'case-nextjs', file:'app/api/harga/route.ts', commits:[commit('533c9c1', 'Next.js: log harga', '25 Des 2026', 'after', 'Route handler harga Next.js.'),commit('e671f1d', 'Next.js: parameter opsi', '25 Des 2026', 'develop', 'Route handler harga Next.js.'),commit('0f333e9', 'Awal: Route handler harga Next.js', '25 Des 2026', 'master', 'Route handler harga Next.js.')], masterCode:'export async function POST(request: Request){ const {total,persen}=await request.json(); return Response.json({total: total-total*persen/100}); }\n', developCode:'export async function POST(request: Request){ const {total,persen,opsi}=await request.json(); return Response.json({total: total-(total*persen/100+(opsi?5000:0))}); }\n', afterCode:"export async function POST(request: Request){ const {total,persen,opsi}=await request.json(); const diskon=total*persen/100+(opsi?5000:0); await db.insert('log_harga',{total,diskon}); return Response.json({total: total-diskon}); }\n" },{ id:'case-aspnet', lang:'ASP.NET', title:'Endpoint harga ASP.NET', repo:'case-aspnet', file:'Controllers/HargaController.cs', commits:[commit('e6e364b', 'ASP.NET: log harga', '25 Des 2026', 'after', 'Endpoint harga ASP.NET.'),commit('f14f2a3', 'ASP.NET: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga ASP.NET.'),commit('af332b9', 'Awal: Endpoint harga ASP.NET', '25 Des 2026', 'master', 'Endpoint harga ASP.NET.')], masterCode:'[ApiController] [Route("api/harga")] class HargaController { [HttpPost] int Harga(int total,int persen){ return total-total*persen/100; } }\n', developCode:'[ApiController] [Route("api/harga")] class HargaController { [HttpPost] int Harga(int total,int persen,bool opsi){ int d=total*persen/100+(opsi?5000:0); return total-d; } }\n', afterCode:'[ApiController] [Route("api/harga")] class HargaController { [HttpPost] int Harga(int total,int persen,bool opsi){ int d=total*persen/100+(opsi?5000:0); Db.Insert("log_harga",total,d); return total-d; } }\n' },{ id:'case-axum', lang:'Axum', title:'Endpoint harga Axum', repo:'case-axum', file:'src/main.rs', commits:[commit('44f1d64', 'Axum: log harga', '25 Des 2026', 'after', 'Endpoint harga Axum.'),commit('ca6033b', 'Axum: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Axum.'),commit('628cd62', 'Awal: Endpoint harga Axum', '25 Des 2026', 'master', 'Endpoint harga Axum.')], masterCode:'async fn harga(Json(input): Json<Input>) -> Json<i32> { Json(input.total - input.total*input.persen/100) }\nfn router() { Router::new().route("/api/harga", post(harga)); }\n', developCode:'async fn harga(Json(input): Json<Input>) -> Json<i32> { let d=input.total*input.persen/100 + if input.opsi {5000} else {0}; Json(input.total-d) }\nfn router() { Router::new().route("/api/harga", post(harga)); }\n', afterCode:'async fn harga(Json(input): Json<Input>) -> Json<i32> { let d=input.total*input.persen/100 + if input.opsi {5000} else {0}; db_insert("log_harga", input.total, d); Json(input.total-d) }\nfn router() { Router::new().route("/api/harga", post(harga)); }\n' },{ id:'case-phoenix', lang:'Phoenix', title:'Endpoint harga Phoenix', repo:'case-phoenix', file:'lib/harga_web/controllers/harga_controller.ex', commits:[commit('203ee0c', 'Phoenix: log harga', '25 Des 2026', 'after', 'Endpoint harga Phoenix.'),commit('1f7c0aa', 'Phoenix: parameter opsi', '25 Des 2026', 'develop', 'Endpoint harga Phoenix.'),commit('c803de9', 'Awal: Endpoint harga Phoenix', '25 Des 2026', 'master', 'Endpoint harga Phoenix.')], masterCode:'defmodule HargaWeb.HargaController do\n  def create(conn, %{"total" => total, "persen" => persen}) do\n    json(conn, %{total: total - div(total * persen, 100)})\n  end\nend\n# router: post "/api/harga", HargaController, :create\n', developCode:'defmodule HargaWeb.HargaController do\n  def create(conn, %{"total" => total, "persen" => persen, "opsi" => opsi}) do\n    json(conn, %{total: total - (div(total * persen, 100) + if(opsi, do: 5000, else: 0))})\n  end\nend\n# router: post "/api/harga", HargaController, :create\n', afterCode:'defmodule HargaWeb.HargaController do\n  def create(conn, %{"total" => total, "persen" => persen, "opsi" => opsi}) do\n    diskon = div(total * persen, 100) + if(opsi, do: 5000, else: 0)\n    Db.insert("log_harga", total, diskon)\n    json(conn, %{total: total - diskon})\n  end\nend\n# router: post "/api/harga", HargaController, :create\n' },{ id:'case-flutter', lang:'Flutter', title:'Harga Flutter + Firestore', repo:'case-flutter', file:'lib/harga.dart', commits:[commit('f75994c', 'Flutter: log harga', '25 Des 2026', 'after', 'Harga Flutter + Firestore.'),commit('4f97d50', 'Flutter: parameter opsi', '25 Des 2026', 'develop', 'Harga Flutter + Firestore.'),commit('e572531', 'Awal: Harga Flutter + Firestore', '25 Des 2026', 'master', 'Harga Flutter + Firestore.')], masterCode:'int hitungHarga(int total,int persen){ return total-total*persen~/100; }\n', developCode:'int hitungHarga(int total,int persen,bool opsi){ final d=total*persen~/100+(opsi?5000:0); return total-d; }\n', afterCode:"Future<int> hitungHarga(int total,int persen,bool opsi) async { final d=total*persen~/100+(opsi?5000:0); await FirebaseFirestore.instance.collection('log_harga').add({'total':total,'diskon':d}); return total-d; }\nclass HargaPage extends StatefulWidget { const HargaPage({super.key}); }\nclass _HargaPageState extends State<HargaPage> { final totalController=TextEditingController(); void initState(){super.initState();} void dispose(){totalController.dispose();super.dispose();} Widget build(BuildContext context){ return FutureBuilder(future: hitungHarga(100000,10,true), builder: (_,s)=>Text('${s.data}')); } }\nclass HargaCubit extends Cubit<int> { HargaCubit():super(0); }\nfinal hargaProvider = StateProvider<int>((ref)=>0);\nfinal app=MaterialApp(routes:{'/harga':(_)=>HargaPage()}, home: BlocProvider<HargaCubit>(create:(_)=>HargaCubit(), child: ChangeNotifierProvider<HargaModel>(create:(_)=>HargaModel())));\nfinal route=GoRoute(path:'/detail-harga');\nFuture<void> simpan() async { await FirebaseAuth.instance.signInWithEmailAndPassword(email:'a@b.c',password:'rahasia'); await FirebaseStorage.instance.ref().putFile(file); const ch=MethodChannel('cipta/harga'); await ch.invokeMethod('hitungNative'); }\n" },{ id:'case-react', lang:'React', title:'Harga React + log', repo:'case-react', file:'src/Harga.tsx', commits:[commit('13d4a28', 'React: log harga', '25 Des 2026', 'after', 'Harga React + log.'),commit('65a898c', 'React: parameter opsi', '25 Des 2026', 'develop', 'Harga React + log.'),commit('953002b', 'Awal: Harga React + log', '25 Des 2026', 'master', 'Harga React + log.')], masterCode:'export function Harga({total,persen}:{total:number,persen:number}){ const hasil=total-total*persen/100; return <div>{hasil}</div>; }\n', developCode:'export function Harga({total,persen,opsi}:{total:number,persen:number,opsi:boolean}){ const hasil=total-(total*persen/100+(opsi?5000:0)); return <div>{hasil}</div>; }\n', afterCode:"export function Harga({total,persen,opsi}:{total:number,persen:number,opsi:boolean}){ const diskon=total*persen/100+(opsi?5000:0); db.insert('log_harga',{total,diskon}); return <div>{total-diskon}</div>; }\n" },{ id:'case-tauri', lang:'Tauri', title:'Command harga Tauri Rust + React', repo:'case-tauri', file:'src-tauri/src/main.rs', commits:[commit('6f8c9bc', 'Tauri: log harga', '25 Des 2026', 'after', 'Command harga Tauri Rust + React.'),commit('985f5cc', 'Tauri: parameter opsi', '25 Des 2026', 'develop', 'Command harga Tauri Rust + React.'),commit('568842f', 'Awal: Command harga Tauri Rust + React', '25 Des 2026', 'master', 'Command harga Tauri Rust + React.')], masterCode:'#[tauri::command]\nfn hitung_harga(total: i32, persen: i32) -> i32 { total - total*persen/100 }\n', developCode:'#[tauri::command]\nfn hitung_harga(total: i32, persen: i32, opsi: bool) -> i32 { total - (total*persen/100 + if opsi {5000} else {0}) }\n', afterCode:'#[tauri::command]\nfn hitung_harga(total: i32, persen: i32, opsi: bool) -> i32 { let d=total*persen/100 + if opsi {5000} else {0}; db_insert("log_harga", total, d); total-d }\n' }];
CASES.push(...LANG_CASE_DEFS.map(langCase), ...FRAMEWORK_CASE_DEFS.map(langCase));

export function makeScannedCase({ id, repo, lang, file, code, fields = [], endpoints = [], functions = [], effects = [], fileCount = 0 }) {
  const inputs = (fields.length ? fields.slice(0, 8) : [{ name: 'total', type: 'number' }]).map((f) => ({
    name: f.name, type: f.type === 'number' ? 'number' : f.type === 'boolean' ? 'boolean' : 'string',
    def: f.type === 'number' ? 200000 : f.type === 'boolean' ? true : 'tes_' + f.name, since: 'develop',
  }));
  const spanDefs = [
    { name: endpoints[0] ? `${endpoints[0].method} ${endpoints[0].path}` : (functions[0]?.name || 'scan folder'), kind: 'endpoint', depth: 0, start: 0, width: 100 },
    { name: functions[0]?.name || 'function', kind: 'function', depth: 1, start: 8, width: 54 },
    { name: effects[0] ? `${effects[0]} log` : 'RETURN', kind: 'db', depth: 1, start: 66, width: 26 },
  ];
  return defineCase({
    id, lang, title: `Scan folder · ${fileCount} file`, repo, file, commits: [],
    masterCode: '', developCode: code, afterCode: code,
    branches: branches(['Folder belum dipilih.','Field terdeteksi dari folder.','Flow terdeteksi dari folder.','Isi folder saat dipilih.'], 'feature/scan-folder', 'feature/scan-folder · scan'),
    inputs, spanDefs,
    changes: [{ step: 1, level: effects.length || endpoints.length ? 'REVIEW' : 'AMAN',
      forward: [`Field terdeteksi: ${fields.map(f=>f.name).join(', ') || '-'}`, `Flow: ${endpoints.map(e=>e.method+' '+e.path).join(', ') || functions.map(f=>f.name).join(', ') || '-'}`, `Side-effect: ${effects.join(', ') || '-'}`],
      reverse: ['Kembali ke sebelum scan folder.'] },
      { step: 2, level: 'AMAN', forward: ['Scan folder selesai.'], reverse: ['Scan folder dibatalkan.'] }],
    snapshot(stage, vals) {
      const sides = {};
      for (const sp of spanDefs) sides[sp.name] = side({ 'scan.stage': stage, 'scan.file': file, ...Object.fromEntries(Object.entries(vals).map(([k,v])=>[`input.${k}`,v])) },
        stage === 'after' && effects.length ? effects.map(e=>`${e} terdeteksi di ${file}`) : []);
      return { response: { repository: repo, file: fileCount, endpoint: endpoints.length, function: functions.length, field: fields.map(f=>f.name) }, sides };
    },
  });
}

export const defaultInputs = (c) =>
  Object.fromEntries(c.inputs.map((i) => [i.name, i.def]));
