#!/usr/bin/env node
// Tinker: jalankan function dari kode before & after dengan argumen sama,
// bandingkan outputnya. Tanpa AI. Contoh:
//   node tinker.mjs --before examples/before.js --after examples/after.js --call "hitungTotal([{harga:100},{harga:50}])"
//   node tinker.mjs --file app.php --call "hitungTotal([100,50])"
import fs from 'node:fs';import {execFileSync} from 'node:child_process';
const a=process.argv.slice(2),opt={};
for(let i=0;i<a.length;i++)if(a[i].startsWith('--'))opt[a[i].slice(2)]=a[++i];
function runJS(code,call){
  let clean=code.replace(/export\s+(default\s+)?/g,'');
  // buang registrasi endpoint app.get/post/... beserta body-nya (brace matching)
  for(;;){const m=/\b(?:app|router)\.(?:get|post|put|patch|delete)\s*\(/.exec(clean);if(!m)break;
    let d=0,i=clean.indexOf('(',m.index),j=i;
    for(;j<clean.length;j++){if(clean[j]==='(')d++;if(clean[j]===')'&&--d===0)break;}
    clean=clean.slice(0,m.index)+clean.slice(j+1).replace(/^\s*;/,'');}
  return new Function(`return (async()=>{${clean};return await (${call});})();`)();
}
function runPHP(code,call){
  const src=code.replace(/^<\?php/,'');
  const out=execFileSync('php',['-r',src+`echo json_encode(${call});`],{encoding:'utf8'});
  return JSON.parse(out);
}
async function run(file,call){
  const code=fs.readFileSync(file,'utf8');
  try{return{ok:true,value:file.endsWith('.php')?runPHP(code,call):await runJS(code,call)};}
  catch(e){return{ok:false,error:String(e.message||e)};}
}
const call=opt.call;if(!call){console.error('Butuh --call "namaFunction(argumen)"');process.exit(2);}
if(opt.before&&opt.after){
  const b=await run(opt.before,call),af=await run(opt.after,call);
  console.log('BEFORE',JSON.stringify(b));console.log('AFTER ',JSON.stringify(af));
  const same=JSON.stringify(b)===JSON.stringify(af);
  console.log(same?'OUTPUT SAMA':'OUTPUT BERUBAH — cek apakah memang disengaja');
  process.exit(same?0:1);
}else if(opt.file){console.log(JSON.stringify(await run(opt.file,call))); }
