import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, defaultInputs, inputsFor } from './src/case-data.js';

const get = (id) => CASES.find((x) => x.id === id);
const run = (id, before, after, over = {}) => {
  const c = get(id);
  return c.run({ ...defaultInputs(c), ...over }, before, after);
};
const featureId = (c) => c.branches[2].id;

test('tiap case punya 4 branch: master, develop, feature/refactor, working tree', () => {
  for (const c of CASES) {
    assert.equal(c.branches.length, 4, c.id);
    assert.deepEqual(
      c.branches.map((b) => b.label),
      [
        'master · HEAD',
        'develop · integrasi',
        `${featureId(c)} · sudah commit`,
        'working tree · belum commit',
      ],
      c.id,
    );
    for (const b of c.branches) assert.ok(b.note.length > 10, `${c.id}:${b.id}`);
    // Isi develop (tahap tengah) benar-benar kode tersendiri.
    assert.ok(c.developCode.length > 50, c.id);
  }
  assert.equal(featureId(get('case-rust')), 'feature/reservasi-stok');
  assert.equal(featureId(get('case-php')), 'refactor/rapikan-nama');
  assert.equal(featureId(get('case-laravel')), 'feature/cicilan');
  assert.equal(featureId(get('case-dart')), 'feature/ongkir-express');
  assert.equal(featureId(get('case-vibe-code')), 'feature/kode-promo');
  assert.equal(featureId(get('case-typescript')), 'feature/pajak-checkout');
  assert.equal(featureId(get('case-core-modul')), 'feature/core-pricing-promo');
});

test('verdict transisi branch sama seperti Space sidebar', () => {
  const expected = {
    'case-rust': ['REVIEW', 'REVIEW', 'REVIEW'],
    'case-php': ['AMAN', 'AMAN', 'AMAN'],
    'case-laravel': ['REVIEW', 'REVIEW', 'REVIEW'],
    'case-dart': ['REVIEW', 'REVIEW', 'REVIEW'],
    'case-vibe-code': ['REVIEW', 'REVIEW', 'REVIEW'],
    // TypeScript: develop masih REVIEW (total dipertahankan),
    // BREAKING baru saat total hilang di develop -> working tree.
    'case-typescript': ['REVIEW', 'BREAKING', 'BREAKING'],
    'case-core-modul': ['REVIEW', 'REVIEW', 'REVIEW'],
  };
  for (const c of CASES) {
    const [m2d, d2w, m2w] = expected[c.id] || ['REVIEW', 'REVIEW', 'REVIEW'];
    assert.equal(run(c.id, 'master', 'develop').verdict, m2d, `${c.id} master->develop`);
    assert.equal(run(c.id, 'develop', 'working-tree').verdict, d2w, `${c.id} develop->working`);
    assert.equal(run(c.id, 'master', 'working-tree').verdict, m2w, `${c.id} master->working`);
    // Feature/refactor isinya sama persis dengan working tree.
    assert.equal(run(c.id, 'master', featureId(c)).verdict, m2w, `${c.id} master->feature`);
    assert.equal(run(c.id, 'develop', featureId(c)).verdict, d2w, `${c.id} develop->feature`);
  }
});

test('rust: reservasi masuk di develop, log gudang baru di working tree', () => {
  const m2d = run('case-rust', 'master', 'develop');
  assert.equal(m2d.response.before.stok_akhir, 70);
  assert.equal(m2d.response.after.stok_akhir, 100);
  const logM2d = m2d.spans.find((s) => s.name.includes('UPDATE gudang'));
  assert.equal(logM2d.after.attrs['span.status'], 'tidak ada di branch ini');

  const d2w = run('case-rust', 'develop', 'working-tree');
  assert.deepEqual(d2w.response.before, d2w.response.after);
  const logD2w = d2w.spans.find((s) => s.name.includes('UPDATE gudang'));
  assert.match(logD2w.after.logs[0], /UPDATE gudang stok=70 reservasi=80/);
});

test('laravel: cicilan+jadwal di develop, email+field cicilan baru di working tree', () => {
  const m2d = run('case-laravel', 'master', 'develop');
  assert.deepEqual(m2d.response.after, { status: 'lunas' });
  assert.ok(m2d.spans.some((s) => s.name.includes('JadwalCicilan') && s.after.logs.length));
  const mailM2d = m2d.spans.find((s) => s.name.includes('Mail::send'));
  assert.equal(mailM2d.after.attrs['span.status'], 'tidak ada di branch ini');

  const d2w = run('case-laravel', 'develop', 'working-tree');
  assert.deepEqual(d2w.response.before, { status: 'lunas' });
  assert.deepEqual(d2w.response.after, { status: 'lunas', cicilan: 12 });
  const mailD2w = d2w.spans.find((s) => s.name.includes('Mail::send'));
  assert.match(mailD2w.after.logs[0], /EMAIL budi@example\.com BuktiBayar/);
});

test('php: develop trim nama+email, working tree hanya nama', () => {
  const over = { email: '  budi@example.com  ' };
  const insert = (r) => r.spans.find((s) => s.name.includes('Db::insert'));
  assert.match(insert(run('case-php', 'master', 'develop', over)).after.logs[0], /email=budi@example\.com$/);
  assert.match(
    insert(run('case-php', 'develop', 'working-tree', over)).after.logs[0],
    /email= {2}budi@example\.com {2}$/,
  );
});

test('typescript: develop total+pajak, working tree total hilang', () => {
  const m2d = run('case-typescript', 'master', 'develop');
  assert.deepEqual(m2d.response.before, { total: 200000 });
  assert.deepEqual(m2d.response.after, { total: 222000, pajak: 22000 });
  const d2w = run('case-typescript', 'develop', 'working-tree');
  assert.deepEqual(d2w.response.after, { subtotal: 200000, pajak: 22000, grand_total: 222000 });
  // Terbalik juga breaking: grand_total/subtotal hilang.
  assert.equal(run('case-typescript', 'working-tree', 'master').verdict, 'BREAKING');
});

test('branch sama / isi sama persis -> tidak ada diff, AMAN', () => {
  for (const c of CASES) {
    for (const [b, a] of [
      ['master', 'master'],
      ['develop', 'develop'],
      [featureId(c), 'working-tree'],
      ['working-tree', featureId(c)],
    ]) {
      const r = run(c.id, b, a);
      assert.equal(r.noDiff, true, `${c.id} ${b}->${a}`);
      assert.equal(r.verdict, 'AMAN', `${c.id} ${b}->${a}`);
      assert.deepEqual(r.response.before, r.response.after, `${c.id} ${b}->${a}`);
    }
  }
});

test('input mengikuti branch yang dibandingkan', () => {
  const names = (id, b, a) => inputsFor(get(id), b, a).map((i) => i.name);
  assert.deepEqual(names('case-rust', 'master', 'master'), ['stok', 'qty']);
  assert.ok(names('case-rust', 'master', 'develop').includes('reservasi'));
  assert.deepEqual(names('case-laravel', 'master', 'develop'), ['total', 'metode', 'cicilan']);
  assert.ok(names('case-laravel', 'master', 'working-tree').includes('email'));
  assert.ok(!names('case-dart', 'master', 'master').includes('express'));
  assert.ok(names('case-vibe-code', 'develop', 'develop').includes('kodePromo'));
  assert.ok(!names('case-vibe-code', 'develop', 'develop').includes('email'));
});

test('id commit lama asli bisa dipilih sebagai before/after', () => {
  for (const c of CASES) {
    assert.ok(c.commits.length >= 1, c.id);
    for (const cm of c.commits) {
      assert.match(cm.id, /^[0-9a-f]{7}$/, `${c.id}:${cm.id}`);
      assert.ok(cm.label.includes(cm.id), cm.label);
    }
  }
  // Antar commit lama case-core: pricing belum berubah di kedua commit,
  // jadi verdict AMAN; perubahan core baru muncul HEAD -> working tree.
  assert.equal(run('case-core-modul', 'dae4f0d', '0f0c497').verdict, 'AMAN');
  assert.equal(run('case-core-modul', '0f0c497', 'working-tree').verdict, 'REVIEW');
  assert.equal(run('case-rust', 'b950058', '72d8800').verdict, 'REVIEW');
});
