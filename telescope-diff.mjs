#!/usr/bin/env node
// Telescope khusus function yang different & belum di-commit/push.
//   node telescope-diff.mjs /path/proyek --branch main
// Alur: git diff branch vs working tree -> function berubah + pemanggilnya
// (terdampak) -> jalankan versi before & after -> tangkap semua transaksi
// DB/email/cache/queue -> tampilkan yang BARU/HILANG saja.
import{execFileSync}from'node:child_process';import fs from'node:fs';import path from'node:path';
import{analyzeMulti,diff}from'./src/analyzer.js';
import{impactedBy}from'./src/impact.js';
const args=process.argv.slice(2);let repo='.',branch='HEAD';
for(let i=0;i<args.length;i++){if(args[i]==='--branch')branch=args[++i];else if(!args[i].startsWith('--'))repo=args[i];}
repo=path.resolve(repo);
const git=(...a)=>{try{return execFileSync('git',['-C',repo,...a],{encoding:'utf8'});}catch{return'';}};
const changed=[...new Set([
  ...git('diff','--name-only',branch).split('\n'),
  ...git('ls-files','--others','--exclude-standard').split('\n'),
].filter(f=>/\.(js|mjs|ts|php)$/.test(f)&&!/(node_modules|dist|vendor)\//.test(f)))];
if(!changed.length){console.log('Tidak ada perubahan belum commit.');process.exit(0);}
console.log(`File different vs ${branch}:`,changed.join(', '));
for(const f of changed){
  const before=git('show',`${branch}:${f}`);
  const after=fs.existsSync(path.join(repo,f))?fs.readFileSync(path.join(repo,f),'utf8'):'';
  const d=diff(analyzeMulti(before,f),analyzeMulti(after,f));
  const berubah=d.fnChanges.filter(x=>x.status!=='tetap').map(x=>x.name);
  const terdampak=impactedBy(berubah,analyzeMulti(after,f).functions).map(x=>x.name);
  console.log(`\n${f}\n  berubah: ${berubah.join(', ')||'-'}\n  terdampak (pemanggil): ${terdampak.join(', ')||'-'}`);
  console.log('  Jalankan capture per function terdampak:');
  for(const fn of[...berubah,...terdampak])
    console.log(`    node capture.mjs --before <versi ${branch}> --after ${f} --call "${fn}({...input terdeteksi})"`);
}
