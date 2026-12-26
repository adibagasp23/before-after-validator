import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, defaultInputs } from './src/case-data.js';

const run = (id, over = {}) => {
  const c = CASES.find((x) => x.id === id);
  return c.run({ ...defaultInputs(c), ...over });
};

test('42 case bahasa + framework semua bahasa + core lintas modul)', () => {
  assert.equal(CASES.length, 42);
  assert.deepEqual(
    CASES.map((c) => c.lang),
    ['Rust', 'PHP', 'Laravel', 'Dart', 'JavaScript', 'TypeScript', 'JavaScript · Core', 'Python', 'Go', 'Java', 'C#', 'Ruby', 'Kotlin', 'Swift', 'C', 'C++', 'Bash', 'Elixir', 'Elm', 'Lua', 'Objective-C', 'OCaml', 'ReScript', 'Scala', 'Solidity', 'Vue', 'Zig', 'Express', 'FastAPI', 'Flask', 'Gin', 'Spring', 'Django', 'Rails', 'NestJS', 'Next.js', 'ASP.NET', 'Axum', 'Phoenix', 'Flutter', 'React', 'Tauri'],
  );
  for (const c of CASES) {
    const r = c.run(defaultInputs(c));
    assert.ok(r.spans.length >= 3, c.id);
    assert.ok(r.response.before && r.response.after, c.id);
    for (const s of r.spans) assert.ok(s.before && s.after, `${c.id}:${s.name}`);
  }
});

test('rust: reservasi mengubah hasil stok', () => {
  const r = run('case-rust'); // stok 100, qty 30, reservasi 80
  assert.equal(r.response.before.stok_akhir, 70);
  assert.equal(r.response.after.stok_akhir, 100);
  assert.equal(r.verdict, 'REVIEW');
});

test('php: nama di-trim, response sama, AMAN', () => {
  const r = run('case-php');
  assert.equal(r.verdict, 'AMAN');
  assert.deepEqual(r.response.before, r.response.after);
  const insert = r.spans.find((s) => s.name.includes('Db::insert'));
  assert.match(insert.after.logs[0], /"Budi Santoso"/);
});

test('laravel: cicilan + jadwal + email, response aditif', () => {
  const r = run('case-laravel');
  assert.equal(r.response.after.cicilan, 12);
  assert.ok(r.spans.some((s) => s.name.includes('JadwalCicilan')));
  assert.ok(r.spans.some((s) => s.name.includes('Mail::send')));
});

test('dart: express menambah 15000', () => {
  const r = run('case-dart'); // berat 2, jarak 10
  assert.equal(r.response.before.ongkir, 7000);
  assert.equal(r.response.after.ongkir, 22000);
  assert.equal(run('case-dart', { express: false }).response.after.ongkir, 7000);
});

test('javascript: kode promo memotong 5000 + delete kupon', () => {
  const r = run('case-vibe-code'); // total 200000, persen 10, promo HEMAT
  assert.equal(r.response.before.total, 180000);
  assert.equal(r.response.after.total, 175000);
  const del = r.spans.find((s) => s.name.includes('kupon'));
  assert.match(del.after.logs[0], /DELETE kupon kode=HEMAT/);
});

test('typescript: pajak 11%, field total hilang, BREAKING', () => {
  const r = run('case-typescript'); // harga 100000, qty 2
  assert.equal(r.verdict, 'BREAKING');
  assert.deepEqual(r.response.before, { total: 200000 });
  assert.deepEqual(r.response.after, { subtotal: 200000, pajak: 22000, grand_total: 222000 });
  assert.equal(r.response.status, 201);
});

test('core: pemanggil lintas modul yang tidak berubah tetap terdampak', () => {
  const r = run('case-core-modul'); // total 200000, persen 15
  assert.equal(r.verdict, 'REVIEW');
  assert.deepEqual(r.response.before, { total: 170000 });
  assert.equal(r.response.after.total, 170000);
  assert.match(r.response.after.kodePromo, /belum diteruskan modules\/order\.js::buatOrder/);
  const names = r.spans.map((s) => s.name);
  assert.ok(names.includes('modules/order.js::buatOrder'));
  assert.ok(names.includes('modules/promo.js::buatPromo'));
  assert.ok(names.includes('modules/invoice.js::buatInvoice'));
  const orderSpan = r.spans.find((s) => s.name.includes('buatOrder'));
  const promoSpan = r.spans.find((s) => s.name.includes('buatPromo'));
  assert.equal(promoSpan.depth, orderSpan.depth);
  assert.ok(names.includes('POST /api/invoice (api.js)'));
  assert.match(r.reasons.join(' '), /Terdampak lintas modul/);
  const log = r.spans.find((s) => s.name.includes('log_diskon'));
  assert.match(log.after.logs[0], /INSERT log_diskon total=200000/);
});

test('core-modul: trace 12 span, subtree core di bawah order + promo sejajar', () => {
  const r = run('case-core-modul');
  assert.equal(r.spans.length, 12);
  assert.equal(r.spans.filter((s) => s.name.endsWith('hitungDiskon')).length, 2);
  assert.equal(r.spans.filter((s) => s.name === 'INSERT log_diskon' && s.status === 'BARU').length, 2);
  assert.equal(r.spans.filter((s) => s.name === 'DELETE kupon' && s.status === 'BARU').length, 2);
  const order = r.spans.find((s) => s.name.includes('buatOrder'));
  const promo = r.spans.find((s) => s.name.includes('buatPromo'));
  assert.equal(order.depth, promo.depth);
  assert.equal(order.relation, 'langsung');
  assert.equal(r.spans[0].relation, 'berantai');
});
