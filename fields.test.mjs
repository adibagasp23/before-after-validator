import {test} from 'node:test';import assert from 'node:assert';
import {detectFields,buildTestInput} from './src/fields.js';
test('deteksi field endpoint + validasi',()=>{
  const code=`app.post('/api/order',async(req,res)=>{
    const {nama,email}=req.body;
    const total=req.body.total; const diskon=req.body.diskon;
    // validasi: 'umur' => 'required|integer' });`;
  const f=detectFields(code);const names=f.map(x=>x.name);
  for(const n of['nama','email','total','diskon','umur'])assert.ok(names.includes(n),n);
  assert.equal(f.find(x=>x.name==='umur').type,'number');
  assert.equal(buildTestInput(f).total,100);});
