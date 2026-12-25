import{test}from'node:test';import assert from'node:assert';
import{impactedBy,sideEffectsOf}from'./src/impact.js';
test('diskon berubah -> transaksi terdampak berantai',()=>{
  const fns=[{name:'diskon',calls:[]},{name:'transaksi',calls:['diskon','simpan']},
    {name:'checkout',calls:['transaksi']},{name:'lain',calls:[]}];
  const names=impactedBy(['diskon'],fns).map(x=>x.name);
  assert.ok(names.includes('transaksi')&&names.includes('checkout')&&!names.includes('lain'));});
test('efek samping insert/update/delete/email',()=>{
  const fx=sideEffectsOf(`await db.insert(o); Order::where('id',1)->update([]); Mail::to($e)->send(); cache.put('x');`);
  for(const l of['INSERT','UPDATE','EMAIL','CACHE'])assert.ok(fx.includes(l),l);});
import{impactedAcrossModules}from'./src/impact.js';
test('function core berubah -> pemanggil lintas modul + berantai + endpoint',()=>{
  const fns=[
    {name:'hitungDiskon',file:'core/pricing.js',calls:[]},
    {name:'buatOrder',file:'modules/order.js',calls:['hitungDiskon']},
    {name:'buatInvoice',file:'modules/invoice.js',calls:['buatOrder']},
    {name:'lain',file:'modules/lain.js',calls:['sesuatu']},
  ];
  const eps=[{method:'POST',path:'/api/invoice',handler:'inline',file:'api.js',process:['buatInvoice']}];
  const r=impactedAcrossModules(['core/pricing.js::hitungDiskon'],fns,eps);
  assert.deepEqual(r.functions.map(x=>x.id),['modules/order.js::buatOrder','modules/invoice.js::buatInvoice']);
  assert.equal(r.functions[0].direct,true);
  assert.equal(r.functions[1].direct,false);
  assert.deepEqual(r.endpoints.map(x=>x.endpoint),['POST /api/invoice']);
});

test('dua pemanggil langsung setara sama-sama direct (sejajar)',()=>{
  const fns=[
    {name:'hitungDiskon',file:'core/pricing.js',calls:[]},
    {name:'buatOrder',file:'modules/order.js',calls:['hitungDiskon']},
    {name:'buatPromo',file:'modules/promo.js',calls:['hitungDiskon']},
    {name:'buatInvoice',file:'modules/invoice.js',calls:['buatOrder']},
  ];
  const r=impactedAcrossModules(['core/pricing.js::hitungDiskon'],fns);
  const byName=Object.fromEntries(r.functions.map(x=>[x.name,x]));
  assert.equal(byName.buatOrder.direct,true);
  assert.equal(byName.buatPromo.direct,true);
  assert.equal(byName.buatInvoice.direct,false);
});
