import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dangerousChanges, vibeChecklist, edgeCases, fixPrompt, commitReport } from './src/vibe.js';
test('vibe: checklist, bahaya, prompt, laporan',()=>{
  const before="validate({nama:'required'}); auth(); db.where(id).delete()";
  const after="db.delete(); const api_key='123456789secret'";
  assert.ok(dangerousChanges(before,after).length>=3);
  const run={verdict:'REVIEW',reasons:['INSERT log baru']};
  const list=vibeChecklist({before,after,run,inputs:[{name:'opsi',type:'boolean',since:'develop'}]});
  assert.ok(list.some(i=>!i.ok&&i.label.includes('opsi')));
  assert.ok(edgeCases([{name:'total',type:'number'}]).includes('total=0'));
  assert.ok(fixPrompt({repo:'case-x',file:'a.js',run,checklist:list}).includes('opsi'));
  assert.ok(commitReport({repo:'case-x',file:'a.js',run,checklist:list}).includes('REVIEW'));
});
