import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
test('CLI: worktree staged/unstaged/untracked + belum push + field/DTO/DB/integrasi',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bav-'));
  const remote=path.join(dir,'remote.git'), repo=path.join(dir,'repo');
  const git=(cwd,...a)=>execFileSync('git',['-C',cwd,...a],{encoding:'utf8'});
  execFileSync('git',['init','--bare','-q',remote]); execFileSync('git',['init','-q','-b','main',repo]);
  git(repo,'config','user.email','a@b.c'); git(repo,'config','user.name','A');
  fs.writeFileSync(path.join(repo,'a.js'),"export class HargaDto { total: number; }\nfunction harga(total){ return total; }\n");
  git(repo,'add','.'); git(repo,'commit','-qm','awal'); git(repo,'remote','add','origin',remote); git(repo,'push','-q','-u','origin','main');
  fs.writeFileSync(path.join(repo,'a.js'),"export class HargaDto { total: number; opsi: boolean; }\nfunction harga(total,opsi){ db.insert('log_harga',{total,opsi}); sendMail('x'); return total; }\n");
  git(repo,'add','a.js'); git(repo,'commit','-qm','belum push');
  fs.appendFileSync(path.join(repo,'a.js'),"// unstaged\n");
  fs.writeFileSync(path.join(repo,'baru.js'),"function baru(){}\n");
  let out; try{ out=execFileSync('node',['cli.mjs',repo,'--from','HEAD~1','--to','WORKTREE','--json'],{encoding:'utf8'}); }catch(e){ out=e.stdout; } // exit 1 = breaking, JSON tetap keluar
  const r=JSON.parse(out);
  assert.ok(r.unpushed.commits.some(c=>c.includes('belum push')));
  assert.ok(r.worktree.unstaged.includes('a.js'));
  assert.ok(r.worktree.untracked.includes('baru.js'));
  assert.ok(r.fieldChanges.some(x=>x.includes('opsi')));
  assert.ok(r.dtoChanges.some(x=>x.includes('HargaDto.opsi')));
  assert.ok(r.dbTransactions.some(x=>x.includes('INSERT')));
  assert.ok(r.integrations.some(x=>x.includes('EMAIL')));
});
