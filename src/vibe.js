// Fitur penjaga vibe code: deterministik, tanpa AI.
export function dangerousChanges(before='', after=''){
  const out=[];
  const rules=[
    [/required|validate|z\.string|Joi\.|Rule::required/i,'Validasi dihapus/dilonggarkan'],
    [/auth|middleware\(['"]auth|permission|authorize|can\(/i,'Auth/permission berubah'],
    [/where\(|WHERE\s/i,'Query kehilangan filter where'],
  ];
  for(const [re,label] of rules) if(re.test(before)&&!re.test(after)) out.push(label);
  if(/delete\(\)|destroy\(\)|DELETE FROM/i.test(after)&&!/where|WHERE/i.test(after)) out.push('Delete tanpa filter terlihat');
  if(/(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}['"]/i.test(after)) out.push('Secret/API key terlihat di kode');
  if(/Access-Control-Allow-Origin['"]?\s*[:=]\s*['"]\*|cors\(\s*\)|origin:\s*['"]\*/i.test(after)) out.push('CORS dibuka untuk semua origin');
  if(/\.env|DATABASE_URL|APP_KEY/.test(after)&&!/\.env|DATABASE_URL|APP_KEY/.test(before)) out.push('Config/env baru disentuh');
  return [...new Set(out)];
}
export function vibeChecklist({before='',after='',run,inputs=[]}={}){
  const items=[];
  const reasons=run?.reasons||[];
  const newInputs=inputs.filter(i=>i.since);
  items.push({ok:!newInputs.length,label:newInputs.length?`Field baru perlu diteruskan pemanggil: ${newInputs.map(i=>i.name).join(', ')}`:'Tidak ada field baru'});
  items.push({ok:run?.verdict!=='BREAKING',label:run?.verdict==='BREAKING'?'Ada breaking change':'Tidak ada breaking change'});
  const effects=reasons.filter(r=>/INSERT|UPDATE|DELETE|EMAIL|CACHE|QUEUE/i.test(r));
  items.push({ok:!effects.length,label:effects.length?`Side-effect baru: ${effects.join('; ')}`:'Tidak ada side-effect baru'});
  const danger=dangerousChanges(before,after);
  items.push({ok:!danger.length,label:danger.length?`Berbahaya: ${danger.join('; ')}`:'Tidak ada pola berbahaya'});
  items.push({ok:before!==after,label:before!==after?'Ada diff untuk divalidasi':'Tidak ada diff'});
  return items;
}
export function edgeCases(inputs=[]){
  return inputs.flatMap(f=>{
    if(f.type==='number') return [`${f.name}=0`,`${f.name}=-1`,`${f.name}=999999999`];
    if(f.type==='boolean') return [`${f.name}=false`,`${f.name}=true`];
    return [`${f.name}=""`,`${f.name}="teks sangat panjang"`];
  });
}
export function curlExample(endpoint='POST /api/contoh', inputs=[]){
  const [method='POST',path='/api/contoh']=endpoint.split(' ');
  const body=Object.fromEntries(inputs.map(f=>[f.name,f.def]));
  return `curl -X ${method} http://localhost:8000${path} -H "Content-Type: application/json" -d '${JSON.stringify(body)}'`;
}
export function fixPrompt({repo,file,run,checklist=[]}){
  const bad=checklist.filter(i=>!i.ok).map(i=>`- ${i.label}`).join('\n')||'- Tidak ada temuan checklist';
  return `Perbaiki perubahan di repository ${repo}, file ${file}.\nVerdict validator: ${run?.verdict||'-'}\nTemuan:\n${bad}\nAlasan:\n${(run?.reasons||[]).map(r=>'- '+r).join('\n')}\nSyarat: jangan ubah kontrak lama, teruskan field baru dari semua pemanggil, pertahankan response lama, dan jelaskan flow before/after setelah perbaikan.`;
}
export function commitReport({repo,file,run,checklist=[]}){
  return `Validasi ${repo}\nFile: ${file}\nVerdict: ${run?.verdict||'-'}\n${(run?.reasons||[]).map(r=>'- '+r).join('\n')}\nChecklist:\n${checklist.map(i=>`${i.ok?'[x]':'[ ]'} ${i.label}`).join('\n')}\nSaran commit: fix(${repo}): jaga kontrak field dan flow`;
}
