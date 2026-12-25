#!/usr/bin/env node
// CLI Before/After Validator: validasi perubahan satu folder proyek dari git,
// tanpa AI dan tanpa copy-paste kode ke UI.
//   node cli.mjs [folder-proyek]              HEAD vs working tree (default)
//   node cli.mjs [folder] --from HEAD~1 --to HEAD
//   node cli.mjs [folder] --branch main        branch pembanding vs branch aktif/working tree
//   node cli.mjs [folder] --branch main --to feature-x   compare antar branch
//   node cli.mjs [folder] --json              output JSON (buat CI)
//   node cli.mjs [folder] --out laporan.md    simpan laporan markdown
// Exit code 1 kalau ada breaking change, 0 kalau aman — siap dipasang di CI.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeMulti as analyze, diff } from './src/analyzer.js';
import { impactedAcrossModules, sideEffectsOf } from './src/impact.js';
import { detectFields } from './src/fields.js';
import { dtoDiff } from './src/dto.js';
import { buildChangeGroups, fileMetaOf } from './src/groups.js';

const EXT = new Set(['.js','.mjs','.cjs','.jsx','.ts','.tsx','.php','.py','.go','.rs','.java','.cs','.rb','.dart','.c','.cpp','.h','.kt','.swift']);
const args = process.argv.slice(2);
const opt = { repo: '.', from: 'HEAD', to: 'WORKTREE', json: false, out: null };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--from') opt.from = args[++i];
  else if (a === '--to') opt.to = args[++i];
  else if (a === '--out') opt.out = args[++i];
  else if (a === '--branch') opt.from = args[++i];
  else if (a === '--json') opt.json = true;
  else if (a === '--help' || a === '-h') { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 8).join('\n').replace(/^\/\/ ?/gm, '')); process.exit(0); }
  else if (!a.startsWith('--')) opt.repo = a;
  else { console.error(`Opsi tidak dikenal: ${a}`); process.exit(2); }
}
const repo = path.resolve(opt.repo);
const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const gitOrEmpty = (...a) => { try { return git(...a); } catch { return ''; } };

let changed;
try {
  const range = opt.to === 'WORKTREE' ? [opt.from] : [`${opt.from}..${opt.to}`];
  changed = git('diff', '--name-only', ...range).split('\n').filter(Boolean);
  if (opt.to === 'WORKTREE') {
    // File baru yang belum di-add juga ikut divalidasi.
    changed.push(...git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean));
  }
} catch {
  console.error(`Bukan folder git atau ref tidak ditemukan: ${repo} (from=${opt.from} to=${opt.to})`);
  process.exit(2);
}
const SKIP = /(^|\/)(node_modules|dist|build|vendor|\.next|target)\//;
const files = [...new Set(changed)].filter(f => EXT.has(path.extname(f)) && !SKIP.test(f) && !f.endsWith('.min.js'));

const before = { functions: [], endpoints: [] }, after = { functions: [], endpoints: [] };
const fieldChanges=[], dtoChanges=[], dbTx=[], integrations=[];
const fileMeta={};
const INTEGRATION=/EMAIL|CACHE|QUEUE|FILE|HTTP|EVENT|TRANSACTION/;
for (const f of files) {
  const bCode = gitOrEmpty('show', `${opt.from}:${f}`);
  const aCode = opt.to === 'WORKTREE'
    ? (fs.existsSync(path.join(repo, f)) ? fs.readFileSync(path.join(repo, f), 'utf8') : '')
    : gitOrEmpty('show', `${opt.to}:${f}`);
  // Nama function diberi awalan file supaya function bernama sama di file
  // berbeda tidak saling menimpa saat dibandingkan.
  fileMeta[f]=fileMetaOf(bCode,aCode);
  const bFields=new Set(detectFields(bCode).map(f=>f.name));
  for(const f of detectFields(aCode)) if(!bFields.has(f.name)) fieldChanges.push(`${f.name} (${fileLabel(f)})`);
  function fileLabel(){ return f; }
  for(const d of dtoDiff(bCode,aCode)){
    for(const x of d.added) dtoChanges.push(`+${d.name}.${x.name} (${f})`);
    for(const x of d.removed) dtoChanges.push(`-${d.name}.${x} (${f})`);
    for(const x of d.typeChanged) dtoChanges.push(`${d.name}.${x.name}: ${x.from} → ${x.to} (${f})`);
  }
  const bFx=new Set(sideEffectsOf(bCode));
  for(const fx of sideEffectsOf(aCode)) if(!bFx.has(fx)){
    if(/INSERT|UPDATE|DELETE/.test(fx)) dbTx.push(`${fx} (${f})`);
    else if(INTEGRATION.test(fx)) integrations.push(`${fx} (${f})`);
  }
  for (const [code, bucket] of [[bCode, before], [aCode, after]]) {
    const r = analyze(code, f);
    bucket.functions.push(...r.functions.map(fn => ({ ...fn, name: `${f}::${fn.name}` })));
    bucket.endpoints.push(...r.endpoints);
  }
}
const result = diff(before, after);

// Dampak lintas modul: pemanggil function core yang berubah sering berada
// di file yang TIDAK ikut berubah, jadi call graph harus dibangun dari
// seluruh repo versi after, bukan hanya file hasil git diff.
let allFiles = [];
try {
  allFiles = (opt.to === 'WORKTREE'
    ? git('ls-files', '--cached', '--others', '--exclude-standard')
    : git('ls-tree', '-r', '--name-only', opt.to)
  ).split('\n').filter(Boolean);
} catch { allFiles = files; }
const allCodeFiles = [...new Set(allFiles)].filter(f =>
  EXT.has(path.extname(f)) && !SKIP.test(f) && !f.endsWith('.min.js'));
const afterAll = { functions: [], endpoints: [] };
for (const f of allCodeFiles) {
  const code = opt.to === 'WORKTREE'
    ? (fs.existsSync(path.join(repo, f)) ? fs.readFileSync(path.join(repo, f), 'utf8') : '')
    : gitOrEmpty('show', `${opt.to}:${f}`);
  if (!code) continue;
  const r = analyze(code, f);
  afterAll.functions.push(...r.functions);
  afterAll.endpoints.push(...r.endpoints);
}
const changedFunctionIds = result.fnChanges
  .filter(f => f.status !== 'added')
  .map(f => f.name);
result.impacted = impactedAcrossModules(
  changedFunctionIds, afterAll.functions, afterAll.endpoints);
result.scannedFiles = allCodeFiles.length;
// Grup perubahan terhubung: per flow, bukan per file. Yang lepas -> Lainnya.
result.groups = buildChangeGroups({
  changedFunctions: result.fnChanges,
  functions: afterAll.functions,
  endpoints: afterAll.endpoints,
  fileMeta,
  changedFiles: files,
});
result.fieldChanges=[...new Set(fieldChanges)];
result.dtoChanges=[...new Set(dtoChanges)];
result.dbTransactions=[...new Set(dbTx)];
result.integrations=[...new Set(integrations)];
result.worktree={
  staged: gitOrEmpty('diff','--cached','--name-only').split('\n').filter(Boolean),
  unstaged: gitOrEmpty('diff','--name-only').split('\n').filter(Boolean),
  untracked: gitOrEmpty('ls-files','--others','--exclude-standard').split('\n').filter(Boolean),
};
const upstream=gitOrEmpty('rev-parse','--abbrev-ref','--symbolic-full-name','@{upstream}').trim();
result.unpushed={
  upstream: upstream||null,
  commits: upstream ? gitOrEmpty('log','--oneline',`${upstream}..HEAD`).split('\n').filter(Boolean) : [],
  note: upstream ? '' : 'tidak ada upstream, status push tidak bisa dipastikan dari lokal',
};

if (opt.json) {
  console.log(JSON.stringify({ repo, from: opt.from, to: opt.to, files, ...result }, null, 2));
} else {
  const fmt = v => v === null ? '(tidak ada)' : Array.isArray(v) ? (v.join(', ') || '-') : String(v);
  const lines = [
    `# Laporan Before/After — ${path.basename(repo)}`,
    ``,
    `Perbandingan: \`${opt.from}\` → \`${opt.to}\` · ${files.length} file kode berubah${files.length ? `: ${files.join(', ')}` : ''}`,
    ``,
    `## Verdict: ${result.verdict}`,
    ``,
  ];
  if (result.groups.length) {
    lines.push(`## Grup perubahan terhubung (${result.groups.length})`, ``);
    for (const g of result.groups) {
      lines.push(`### ${g.title} — ${g.verdict}`);
      lines.push(`- ${g.fileCount} file berubah: ${g.files.join(', ') || '-'}`);
      if (g.fields.length) lines.push(`- Field baru: ${g.fields.map(f=>'+'+f).join(', ')}`);
      if (g.dtos.length) lines.push(`- DTO: ${g.dtos.join(', ')}`);
      if (g.dbTransactions.length) lines.push(`- Transaksi DB: ${g.dbTransactions.join(' · ')}`);
      if (g.integrations.length) lines.push(`- Integrasi: ${g.integrations.join(' · ')}`);
      if (g.impactedFunctions.length) lines.push(`- Terdampak (file tidak berubah): ${g.impactedFunctions.map(f=>`${f.file}::${f.name}`).join(', ')}`);
      if (g.callees?.length) lines.push(`- Ke bawah sampai function terakhir: ${g.callees.map(f=>`${'  '.repeat(f.depth-1)}${f.file}::${f.name} (tidak berubah, ${f.direct?'langsung':'berantai tingkat '+f.depth}${f.leaf?', function terakhir':''})`).join(' → ')}`);
      if (g.reasons.length) lines.push(`- Terhubung karena: ${g.reasons.join('; ')}`);
      lines.push(``);
    }
  }
  lines.push(`## Worktree belum commit`, `- Staged: ${result.worktree.staged.join(', ')||'-'}`, `- Unstaged: ${result.worktree.unstaged.join(', ')||'-'}`, `- Untracked: ${result.worktree.untracked.join(', ')||'-'}`, ``);
  lines.push(`## Belum push`, result.unpushed.upstream ? `- Upstream: ${result.unpushed.upstream}` : `- ${result.unpushed.note}`, ...result.unpushed.commits.map(c=>`- ${c}`), ``);
  lines.push(`## Field baru (${result.fieldChanges.length})`, ...(result.fieldChanges.map(x=>`- +${x}`)||[]), ``);
  lines.push(`## DTO berubah (${result.dtoChanges.length})`, ...result.dtoChanges.map(x=>`- ${x}`), ``);
  lines.push(`## Transaksi DB baru (${result.dbTransactions.length})`, ...result.dbTransactions.map(x=>`- ${x}`), ``);
  lines.push(`## Integrasi baru (${result.integrations.length})`, ...result.integrations.map(x=>`- ${x}`), ``);
  if (result.breaking.length) lines.push(`## Breaking (${result.breaking.length})`, ...result.breaking.map(b => `- ⚠️ ${b}`), ``);
  const section = (title, items, label) => {
    if (!items.length) return;
    lines.push(`## ${title} (${items.length})`);
    for (const it of items) {
      lines.push(`- **${label(it)}** — ${it.status}`);
      for (const c of it.changes) lines.push(`  - ${c.field}: ${fmt(c.before)} → ${fmt(c.after)}`);
    }
    lines.push(``);
  };
  section('Function berubah', result.fnChanges, x => x.name);
  section('Endpoint berubah', result.epChanges, x => x.endpoint);
  if (result.impacted.functions.length || result.impacted.endpoints.length) {
    lines.push(`## Terdampak lintas modul (${result.impacted.functions.length} function, ${result.impacted.endpoints.length} endpoint)`, ``);
    lines.push(`Dipindai dari ${result.scannedFiles} file versi after, termasuk modul yang file-nya tidak berubah.`, ``);
    for (const fn of result.impacted.functions) {
      lines.push(`- **${fn.file}::${fn.name}** — ${fn.direct ? 'pemanggil langsung' : 'terdampak berantai'} via ${fn.via.join(' → ')}`);
    }
    for (const ep of result.impacted.endpoints) {
      lines.push(`- **${ep.endpoint}** (${ep.file}) — endpoint terdampak`);
    }
    lines.push(``);
  }
  if (!result.fnChanges.length && !result.epChanges.length) lines.push(`Tidak ada function/endpoint yang berubah.`, ``);
  const report = lines.join('\n');
  console.log(report);
  if (opt.out) { fs.writeFileSync(opt.out, report); console.error(`Laporan disimpan ke ${opt.out}`); }
}
process.exit(result.breaking.length ? 1 : 0);
