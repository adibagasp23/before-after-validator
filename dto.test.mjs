import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeDtos, dtoDiff } from './src/dto.js';
test('DTO semua bentuk umum kecek field baru/hilang/tipe',()=>{
  const before=`export class CreateHargaDto { total: number; persen: number; }
class HargaRequest(BaseModel):
    total: int
    persen: int
type HargaInput struct { Total int \`json:"total"\` }
record HargaPayload(int total, int persen) {}
class HargaFormRequest extends FormRequest { function rules(){ return ['total'=>'required|numeric']; } }`;
  const after=`export class CreateHargaDto { total: number; persen: string; opsi: boolean; }
class HargaRequest(BaseModel):
    total: int
    opsi: bool
type HargaInput struct { Total int \`json:"total"\`; Opsi bool \`json:"opsi"\` }
record HargaPayload(int total, int persen, boolean opsi) {}
class HargaFormRequest extends FormRequest { function rules(){ return ['total'=>'required|numeric','opsi'=>'required|boolean']; } }`;
  const d=dtoDiff(before,after);
  const by=Object.fromEntries(d.map(x=>[x.name,x]));
  assert.ok(by.CreateHargaDto.added.some(f=>f.name==='opsi'));
  assert.ok(by.CreateHargaDto.typeChanged.some(f=>f.name==='persen'));
  assert.ok(by.HargaRequest.added.some(f=>f.name==='opsi'));
  assert.ok(by.HargaRequest.removed.includes('persen'));
  assert.ok(by.HargaInput.added.some(f=>f.name==='opsi'));
  assert.ok(by.HargaPayload.added.some(f=>f.name==='opsi'));
  assert.ok(by.HargaFormRequest.added.some(f=>f.name==='opsi'));
  assert.ok(analyzeDtos(after).length>=5);
});
