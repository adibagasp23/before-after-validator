import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const CLI = new URL('./cli.mjs', import.meta.url).pathname;

function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bav-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  git('init', '-q');
  git('config', 'user.email', 'test@test.id');
  git('config', 'user.name', 'Test');
  fs.writeFileSync(path.join(dir, 'order.js'),
    `export async function hitungTotal(items){ return items.length; }\n` +
    `app.post('/api/order', async (req,res)=>{ const t = await hitungTotal(req.body.items); res.status(201).json({total:t}); });\n`);
  git('add', '.'); git('commit', '-qm', 'before');
  return dir;
}

test('CLI: perubahan breaking di working tree -> exit 1 + laporan menyebutnya', () => {
  const dir = makeRepo();
  fs.writeFileSync(path.join(dir, 'order.js'),
    `export async function hitungTotal(items, diskon){ return items.length - diskon; }\n` +
    `app.post('/api/order', async (req,res)=>{ const t = await hitungTotal(req.body.items, 0); res.status(202).json({total:t}); });\n`);
  const r = spawnSync('node', [CLI, dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /PERLU REVIEW/);
  assert.match(r.stdout, /Signature order\.js::hitungTotal berubah/);
  assert.match(r.stdout, /POST \/api\/order/);
});

test('CLI: tidak ada perubahan -> exit 0, AMAN', () => {
  const dir = makeRepo();
  const r = spawnSync('node', [CLI, dir], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /AMAN/);
});

test('CLI: --json bisa diparse dan memuat verdict', () => {
  const dir = makeRepo();
  const r = spawnSync('node', [CLI, dir, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(JSON.parse(r.stdout).verdict, /AMAN/);
});

test('CLI: function & endpoint baru saja bukan breaking', () => {
  const dir = makeRepo();
  fs.appendFileSync(path.join(dir, 'order.js'),
    `export function fiturBaru(x){ return x; }\napp.get('/api/baru', async (req,res)=>{ res.status(200).json({ok:true}); });\n`);
  const r = spawnSync('node', [CLI, dir], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /AMAN/);
});

test('CLI: core berubah, modul pemanggil tidak berubah tetap terdeteksi terdampak', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bav-core-'));
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.email', 'test@test.id'); git('config', 'user.name', 'Test');
  fs.mkdirSync(path.join(dir, 'core')); fs.mkdirSync(path.join(dir, 'modules'));
  fs.writeFileSync(path.join(dir, 'core/pricing.js'),
    `export function hitungDiskon(total){ return total * 0.1; }\n`);
  fs.writeFileSync(path.join(dir, 'modules/order.js'),
    `import { hitungDiskon } from '../core/pricing.js';\n` +
    `export function buatOrder(total){ return total - hitungDiskon(total); }\n`);
  fs.writeFileSync(path.join(dir, 'modules/invoice.js'),
    `import { buatOrder } from './order.js';\n` +
    `export function buatInvoice(total){ return buatOrder(total); }\n`);
  fs.writeFileSync(path.join(dir, 'api.js'),
    `app.post('/api/invoice', async (req,res)=>{ const t = buatInvoice(req.body.total); res.json({total:t}); });\n`);
  git('add', '.'); git('commit', '-qm', 'before');
  // Hanya core yang berubah; modul pemanggil tidak disentuh sama sekali.
  fs.writeFileSync(path.join(dir, 'core/pricing.js'),
    `export function hitungDiskon(total, persen){ return total * persen / 100; }\n`);
  const r = spawnSync('node', [CLI, dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /Terdampak lintas modul/);
  assert.match(r.stdout, /modules\/order\.js::buatOrder/);
  assert.match(r.stdout, /modules\/invoice\.js::buatInvoice/);
  assert.match(r.stdout, /POST \/api\/invoice/);
});

test('CLI: diff antar id commit lama yang sudah lewat', () => {
  const dir = makeRepo();
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();
  const before = git('rev-parse', '--short', 'HEAD');
  fs.writeFileSync(path.join(dir, 'order.js'),
    `export async function hitungTotal(items, diskon){ return items.length - diskon; }\n` +
    `app.post('/api/order', async (req,res)=>{ const t = await hitungTotal(req.body.items, 0); res.status(202).json({total:t}); });\n`);
  git('add', '.'); git('commit', '-qm', 'after');
  const after = git('rev-parse', '--short', 'HEAD');
  const r = spawnSync('node', [CLI, dir, '--from', before, '--to', after], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, new RegExp(`${before}.*${after}`));
  assert.match(r.stdout, /Signature order\.js::hitungTotal berubah/);
});
