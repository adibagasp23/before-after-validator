import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildChangeGroups, groupsFromFiles, partialSelectionWarning, tablesOf } from './src/groups.js';

const read = (p) => fs.readFileSync(new URL(`./cases/case-multi-flow/${p}`, import.meta.url), 'utf8');
const multiFlowFiles = () => ({
  'api/routes.js': { after: read('api/routes.js') },
  'core/pricing.js': { before: read('core/pricing.before.js'), after: read('core/pricing.js') },
  'core/diskon-helper.js': { after: read('core/diskon-helper.js') },
  'modules/order.js': { before: read('modules/order.before.js'), after: read('modules/order.js') },
  'modules/invoice.js': { after: read('modules/invoice.js') },
  'modules/ongkir.js': { before: read('modules/ongkir.before.js'), after: read('modules/ongkir.js') },
  'util/format.js': { before: read('util/format.before.js'), after: read('util/format.js') },
});

test('multi-flow: 2 grup terhubung + Lainnya', () => {
  const groups = groupsFromFiles(multiFlowFiles());
  assert.equal(groups.length, 3);
  const [invoice, ongkir, lainnya] = groups;
  assert.equal(invoice.title, 'POST /api/invoice');
  assert.deepEqual(invoice.files.sort(), ['core/pricing.js', 'modules/order.js']);
  assert.ok(invoice.fields.includes('kodePromo'));
  assert.ok(invoice.dbTransactions.includes('INSERT log_diskon'));
  assert.ok(invoice.dbTransactions.includes('DELETE kupon'));
  assert.equal(invoice.verdict, 'REVIEW');
  assert.ok(invoice.impactedFunctions.some((f) => f.name === 'buatInvoice'));
  // Ke bawah sampai function terakhir: helper tidak berubah berantai 2 tingkat.
  assert.deepEqual(invoice.callees.map((f) => [f.name, f.depth, f.direct, f.status, f.leaf]), [
    ['bulatkanDiskon', 1, true, 'tidak berubah', false],
    ['rapikanDiskon', 2, false, 'tidak berubah', true],
  ]);
  assert.equal(invoice.callees[0].file, 'core/diskon-helper.js');
  assert.match(invoice.callees[1].via, /bulatkanDiskon/);
  assert.equal(ongkir.title, 'POST /api/ongkir');
  assert.ok(ongkir.fields.includes('express'));
  assert.ok(ongkir.dbTransactions.includes('INSERT log_ongkir'));
  assert.equal(lainnya.id, 'lainnya');
  assert.equal(lainnya.connected, false);
  assert.deepEqual(lainnya.files, ['util/format.js']);
  assert.equal(lainnya.verdict, 'AMAN');
});

test('DTO dan tabel yang sama menghubungkan file yang tidak saling memanggil', () => {
  const groups = buildChangeGroups({
    changedFunctions: [
      { name: 'a.js::simpanA', status: 'changed' },
      { name: 'b.js::simpanB', status: 'changed' },
      { name: 'c.js::sendiri', status: 'changed' },
    ],
    functions: [
      { name: 'simpanA', file: 'a.js', calls: [] },
      { name: 'simpanB', file: 'b.js', calls: [] },
      { name: 'sendiri', file: 'c.js', calls: [] },
    ],
    endpoints: [],
    fileMeta: {
      'a.js': { dtos: ['HargaDto'], tables: ['log_harga'], dbTransactions: ['INSERT log_harga'] },
      'b.js': { dtos: ['HargaDto'], tables: ['log_harga'], dbTransactions: ['INSERT log_harga'] },
      'c.js': {},
    },
    changedFiles: ['a.js', 'b.js', 'c.js', 'config.js'],
  });
  assert.equal(groups.length, 2);
  assert.equal(groups[0].changedFunctions.length, 2);
  assert.ok(groups[0].reasons.some((r) => r.includes('DTO sama HargaDto')));
  assert.equal(groups[1].id, 'lainnya');
  assert.ok(groups[1].files.includes('config.js'));
});

test('pilihan sebagian memberi peringatan grup kepotong', () => {
  const [invoice] = groupsFromFiles(multiFlowFiles());
  const warn = partialSelectionWarning(invoice, ['core/pricing.js']);
  assert.ok(warn.cut);
  assert.deepEqual(warn.missing, ['modules/order.js']);
  assert.match(warn.message, /kepotong/);
  assert.equal(partialSelectionWarning(invoice, invoice.files), null);
});

test('tablesOf membaca tabel dari pola umum', () => {
  assert.deepEqual(tablesOf("db.insert('log_diskon', {}); INSERT INTO kupon VALUES (1); prisma.order.create({})").sort(),
    ['kupon', 'log_diskon', 'order']);
});

test('callee berantai aman siklus dan berhenti di daun', () => {
  const groups = buildChangeGroups({
    changedFunctions: [{ name: 'a.js::mulai', status: 'changed' }],
    functions: [
      { name: 'pintu', file: 'api.js', calls: ['mulai'] },
      { name: 'mulai', file: 'a.js', calls: ['helperSatu'] },
      { name: 'helperSatu', file: 'h.js', calls: ['helperDua'] },
      { name: 'helperDua', file: 'h.js', calls: ['helperSatu', 'helperTerakhir'] },
      { name: 'helperTerakhir', file: 'h.js', calls: [] },
    ],
    endpoints: [{ method: 'POST', path: '/api/mulai', handler: 'pintu', file: 'api.js', process: ['mulai'] }],
    fileMeta: {},
    changedFiles: ['a.js'],
  });
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].callees.map((f) => [f.name, f.depth, f.direct, f.leaf]), [
    ['helperSatu', 1, true, false],
    ['helperDua', 2, false, false],
    ['helperTerakhir', 3, false, true],
  ]);
});

test('case-core-modul HEAD->working tree: grup invoice + INSERT/DELETE, bukan kosong', async () => {
  const fs = await import('node:fs');
  const r = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
  const groups = groupsFromFiles({
    'api.js': { after: r('./cases/case-core-modul/api.js') },
    'core/pricing.js': { before: r('./cases/case-core-modul/core/pricing.before.js'), after: r('./cases/case-core-modul/core/pricing.js') },
    'modules/order.js': { after: r('./cases/case-core-modul/modules/order.js') },
    'modules/promo.js': { after: r('./cases/case-core-modul/modules/promo.js') },
    'modules/invoice.js': { after: r('./cases/case-core-modul/modules/invoice.js') },
  });
  assert.equal(groups.length, 1);
  assert.equal(groups[0].title, 'POST /api/invoice');
  assert.deepEqual(groups[0].dbTransactions, ['INSERT log_diskon', 'DELETE kupon']);
  assert.deepEqual(groups[0].impactedFunctions.map((f) => f.name), ['buatOrder', 'buatPromo', 'buatInvoice']);
});
