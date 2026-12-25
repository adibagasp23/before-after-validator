import {test} from 'node:test';import assert from 'node:assert';import fs from 'node:fs';
import {analyze,diff} from './src/analyzer.js';
test('endpoint before/after terdeteksi',()=>{
  const b=analyze(fs.readFileSync('examples/before.js','utf8'));
  const a=analyze(fs.readFileSync('examples/after.js','utf8'));
  assert.equal(b.endpoints[0].path,'/api/order');
  const d=diff(b,a);
  assert.ok(d.epChanges[0].changes.some(c=>c.field==='process'));
  assert.ok(d.breaking.length>0);});
