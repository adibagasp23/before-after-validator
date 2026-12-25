import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyzeMulti } from './src/analyzer.js';
import { detectFields } from './src/fields.js';
import { sideEffectsOf } from './src/impact.js';

const cases = [
  ['case-express','src/harga.js','POST /api/harga'],['case-fastapi','main.py','POST /api/harga'],
  ['case-flask','app.py','POST /api/harga'],['case-gin','main.go','POST /api/harga'],
  ['case-spring','src/HargaController.java','POST /api/harga'],['case-django','harga/views.py','ANY /api/harga/'],
  ['case-rails','app/controllers/harga_controller.rb','POST /api/harga'],['case-nestjs','src/harga.controller.ts','POST /api/harga'],
  ['case-nextjs','app/api/harga/route.ts','POST /api/harga'],['case-aspnet','Controllers/HargaController.cs','POST /api/harga'],
  ['case-axum','src/main.rs','POST /api/harga'],['case-phoenix','lib/harga_web/controllers/harga_controller.ex','POST /api/harga'],
  ['case-tauri','src-tauri/src/main.rs','COMMAND hitung_harga'],
];
test('framework: endpoint/command + field opsi + INSERT log terdeteksi', () => {
  for (const [id,file,endpoint] of cases) {
    const code = readFileSync(`cases/${id}/${file}`,'utf8');
    const r = analyzeMulti(code,file);
    assert.ok(r.endpoints.some(e=>`${e.method} ${e.path}`===endpoint), `${id}: ${JSON.stringify(r.endpoints)}`);
    assert.ok(detectFields(code).some(f=>f.name==='opsi'), `${id} field opsi`);
    assert.ok(sideEffectsOf(code).includes('INSERT'), `${id} INSERT`);
  }
  for (const [id,file] of [['case-flutter','lib/harga.dart'],['case-react','src/Harga.tsx']]) {
    const code = readFileSync(`cases/${id}/${file}`,'utf8');
    assert.ok(code.includes('opsi'), id);
    assert.ok(sideEffectsOf(code).includes('INSERT'), `${id} INSERT`);
  }
});
