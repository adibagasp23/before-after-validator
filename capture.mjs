#!/usr/bin/env node
// Mode Telescope: jalankan function beneran, tangkap semua transaksi DB
// (insert/update/delete/select), email, cache, queue, HTTP keluar —
// before vs after, lengkap dengan nilai aslinya.
//   node capture.mjs --before lama.js --after baru.js --call "transaksi({total:1000})"
// Di kode user, DB diakses lewat global `db` (insert/update/delete/select),
// mailer `mail.send`, cache `cache.set/get`, queue `queue.push`.
// Buat Laravel asli: jalankan lewat php artisan tinker + DB::listen (lihat README).
import fs from 'node:fs';
const a=process.argv.slice(2),opt={};
for(let i=0;i<a.length;i++)if(a[i].startsWith('--'))opt[a[i].slice(2)]=a[++i];
function makeRuntime(log){
  const rec=(jenis,detail)=>log.push({jenis,detail,ms:Date.now()});
  return {
    db:{insert:(t,d)=>{rec('INSERT',{tabel:t,data:d});return{id:1,...d};},
        update:(t,w,d)=>{rec('UPDATE',{tabel:t,where:w,data:d});return 1;},
        delete:(t,w)=>{rec('DELETE',{tabel:t,where:w});return 1;},
        select:(t,w)=>{rec('SELECT',{tabel:t,where:w});return[];}},
    mail:{send:(to,subjek)=>rec('EMAIL',{to,subjek})},
    cache:{set:(k,v)=>rec('CACHE-SET',{k,v}),get:k=>{rec('CACHE-GET',{k});return null;}},
    queue:{push:(job,data)=>rec('QUEUE',{job,data})},
  };
}
async function run(file,call){
  const log=[];const rt=makeRuntime(log);
  let code=fs.readFileSync(file,'utf8').replace(/export\s+(default\s+)?/g,'');
  try{
    const value=await new Function('db','mail','cache','queue',
      `return (async()=>{${code};return await (${call});})();`)(rt.db,rt.mail,rt.cache,rt.queue);
    return{ok:true,value,transaksi:log};
  }catch(e){return{ok:false,error:String(e.message||e),transaksi:log};}
}
const call=opt.call;if(!call){console.error('Butuh --call');process.exit(2);}
if(opt.before&&opt.after){
  const b=await run(opt.before,call),af=await run(opt.after,call);
  const show=(label,r)=>{console.log(`\n${label} return:`,JSON.stringify(r.value??r.error));
    r.transaksi.forEach(t=>console.log(' ',t.jenis,JSON.stringify(t.detail)));};
  show('BEFORE',b);show('AFTER',af);
  const key=r=>r.transaksi.map(t=>t.jenis+JSON.stringify(t.detail));
  const baru=key(af).filter(k=>!key(b).includes(k));
  const hilang=key(b).filter(k=>!key(af).includes(k));
  if(baru.length)console.log('\nTransaksi BARU:',baru);
  if(hilang.length)console.log('Transaksi HILANG:',hilang);
  process.exit(baru.length||hilang.length?1:0);
}
