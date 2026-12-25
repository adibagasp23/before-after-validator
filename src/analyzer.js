// Analyzer deterministik TANPA AI: parse function & endpoint dari kode,
// bandingkan before vs after (proses + output), hasilkan verdict validasi.
const FN_PATTERNS=[
  /(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/g,
  /(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\(([^)]*)\)\s*=>/g,
  /^\s*(?:public|private|protected)?\s*(?:static\s+)?(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/gm,
];
const EP_PATTERNS=[
  /\b(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*(?:async\s*)?(?:\(([^)]*)\)|(\w+))/g,
  /Route::(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]\s*,\s*\[?([^\]\)]+)/g,
];
const CALL_KEYWORDS=new Set(['if','for','while','return','switch','catch','function','fn','def','new','typeof','sizeof']);
export function extractCalls(body,selfName=''){
  const calls=[];
  // Tangkap panggilan langsung (hitung()) dan qualified (core.hitung(),
  // Pricing::hitung(), $this->hitung()) supaya dampak lintas modul terbaca.
  for(const m of body.matchAll(/(?:\b(\w+)\s*(\.|::|->)\s*)?\b(\w+)\s*\(/g)){
    const qualifier=m[1], sep=m[2], name=m[3];
    if(CALL_KEYWORDS.has(name)||(!qualifier&&name===selfName))continue;
    calls.push(qualifier?`${qualifier}${sep}${name}`:name);
  }
  return [...new Set(calls)];
}
function bodyOf(code,start){let d=0,i=code.indexOf('{',start);if(i<0)return'';
  for(let j=i;j<code.length;j++){if(code[j]==='{')d++;if(code[j]==='}'&&--d===0)return code.slice(i,j+1);}return code.slice(i);}
export function analyze(code,file=''){
  const functions=[],endpoints=[];
  for(const re of FN_PATTERNS){let m;re.lastIndex=0;
    while((m=re.exec(code))){const body=bodyOf(code,m.index);
      functions.push({name:m[1],params:m[2].trim(),file,
        calls:extractCalls(body,m[1]),
        returns:[...body.matchAll(/return\s+([^;]+);/g)].map(x=>x[1].trim().slice(0,80)),
        throws:/throw\s/.test(body),lines:body.split('\n').length});}}
  for(const re of EP_PATTERNS){let m;re.lastIndex=0;
    while((m=re.exec(code))){const body=bodyOf(code,m.index);
      endpoints.push({method:m[1].toUpperCase(),path:m[2],handler:(m[4]||m[3]||'inline').trim(),file,
        process:[...new Set([...body.matchAll(/(?:await\s+)?(\w+(?:\.\w+)?)\s*\(/g)].map(x=>x[1]))].slice(0,12),
        outputs:[...body.matchAll(/(?:res|response)\.(?:json|send|status)\s*\(([^)]*)\)|return\s+response\(\)->json\(([^)]*)\)/g)].map(x=>(x[1]||x[2]).trim().slice(0,80)),
        statusCodes:[...new Set([...body.matchAll(/status\((\d{3})\)/g)].map(x=>x[1]))]});}}
  return{functions,endpoints};
}
export function diff(before,after){
  const key=f=>f.name, ekey=e=>e.method+' '+e.path;
  const bF=new Map(before.functions.map(f=>[key(f),f])),aF=new Map(after.functions.map(f=>[key(f),f]));
  const bE=new Map(before.endpoints.map(e=>[ekey(e),e])),aE=new Map(after.endpoints.map(e=>[ekey(e),e]));
  const cmp=(b,a,fields)=>fields.filter(f=>JSON.stringify(b?.[f])!==JSON.stringify(a?.[f]))
    .map(f=>({field:f,before:b?.[f]??null,after:a?.[f]??null}));
  const fnChanges=[...new Set([...bF.keys(),...aF.keys()])].map(n=>{
    const b=bF.get(n),a=aF.get(n);
    return{name:n,status:!b?'added':!a?'removed':'changed',changes:cmp(b,a,['params','calls','returns','throws','lines'])};
  }).filter(x=>x.status!=='changed'||x.changes.length);
  const epChanges=[...new Set([...bE.keys(),...aE.keys()])].map(n=>{
    const b=bE.get(n),a=aE.get(n);
    return{endpoint:n,status:!b?'added':!a?'removed':'changed',changes:cmp(b,a,['handler','process','outputs','statusCodes'])};
  }).filter(x=>x.status!=='changed'||x.changes.length);
  const breaking=[
    ...fnChanges.filter(f=>f.status==='removed').map(f=>`Function ${f.name} dihapus`),
    ...fnChanges.filter(f=>f.status==='changed').flatMap(f=>f.changes.filter(c=>c.field==='params').map(()=>`Signature ${f.name} berubah`)),
    ...epChanges.filter(e=>e.status==='removed').map(e=>`Endpoint ${e.endpoint} dihapus`),
    ...epChanges.filter(e=>e.status==='changed').flatMap(e=>e.changes.filter(c=>c.field==='outputs'||c.field==='statusCodes').map(c=>`Output ${e.endpoint} berubah (${c.field})`)),
  ];
  return{fnChanges,epChanges,breaking,verdict:breaking.length?'PERLU REVIEW — ada perubahan breaking':'AMAN — tidak ada breaking change terdeteksi'};
}

// --- Multi-bahasa: pola function per bahasa (deterministik, tanpa AI) ---
const LANG_PATTERNS=[
  [/^\s*def\s+(\w+)\s*\(([^)]*)\)/gm,'python'],
  [/^\s*func\s+(?:\([^)]*\)\s*)?(\w+)\s*\(([^)]*)\)/gm,'go'],
  [/^\s*(?:pub\s+)?(?:async\s+)?fn\s+(\w+)\s*\(([^)]*)\)/gm,'rust'],
  [/^\s*(?:public|private|protected|static|final|\s)+[\w<>\[\]]+\s+(\w+)\s*\(([^)]*)\)\s*(?:throws[\w,\s]+)?\{/gm,'java/c#'],
  [/^\s*def\s+(\w+)\s*(?:\(([^)]*)\))?/gm,'ruby'],
  [/^\s*(?:Future<[^>]+>|void|int|double|bool|String|Widget)\s+(\w+)\s*\(([^)]*)\)\s*(?:async\s*)?\{/gm,'dart'],
  [/^\s*(?:int|void|char|double|float|bool|auto)\s+(\w+)\s*\(([^)]*)\)\s*\{/gm,'c/cpp'],
];
const _analyze=analyze;
export function analyzeMulti(code,file=''){
  const r=_analyze(code,file);const seen=new Set(r.functions.map(f=>f.name));
  for(const[re,lang]of LANG_PATTERNS){let m;re.lastIndex=0;
    while((m=re.exec(code))){if(seen.has(m[1])||['if','for','while'].includes(m[1]))continue;seen.add(m[1]);
      const body=bodyOf(code,m.index);
      r.functions.push({name:m[1],params:(m[2]||'').trim(),file,lang,
        calls:extractCalls(body,m[1]),
        returns:[...body.matchAll(/return\s+([^;\n]+)/g)].map(x=>x[1].trim().slice(0,80)),
        throws:/throw|raise|panic!/.test(body),lines:body.split('\n').length});}}
  // endpoint framework lain: FastAPI/Flask, Gin, Spring, Rails, Laravel apiResource
  const eps=[
    /@(?:app|router)\.(get|post|put|patch|delete)\s*\(\s*['"]([^'"]+)['"]/g,
    /\br\.(GET|POST|PUT|PATCH|DELETE)\s*\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)/g,
    /@(Get|Post|Put|Patch|Delete)Mapping\s*\(\s*['"]([^'"]+)['"]/g,
  ];
  for(const re of eps){let m;re.lastIndex=0;while((m=re.exec(code))){
    r.endpoints.push({method:m[1].toUpperCase(),path:m[2],handler:m[3]||'inline',file,process:[],outputs:[],statusCodes:[]});}}
  r.endpoints.push(...frameworkEndpoints(code,file));
  return r;
}

function frameworkEndpoints(code,file=''){
  const out=[]; const add=(method,path,handler='inline')=>{ if(path&&!out.some(e=>e.method===method&&e.path===path)) out.push({method,path,handler,file,process:[],outputs:[],statusCodes:[]}); };
  let m;
  for(m of code.matchAll(/\bpath\(\s*['"]([^'"]+)['"]\s*,\s*(\w+)/g)) add('ANY','/'+m[1].replace(/^\//,''),m[2]);
  for(m of code.matchAll(/^\s*(?:#\s*routes:\s*|#\s*router:\s*)?(get|post|put|patch|delete)\s+['"](\/[^'"]+)['"]\s*,\s*(?:to:\s*['"]([^'"]+)['"]|(\w+),\s*:(\w+))/gim)) add(m[1].toUpperCase(),m[2],m[3]||`${m[4]}#${m[5]}`);
  const nestBase=code.match(/@Controller\(\s*['"]([^'"]*)['"]\s*\)/)?.[1];
  if(nestBase!==undefined) for(m of code.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*(?:['"]([^'"]*)['"])?\s*\)/g)) add(m[1].toUpperCase(),'/'+[nestBase,m[2]].filter(Boolean).join('/').replace(/^\//,''));
  if(/route\.(ts|js)$/.test(file)) for(m of code.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)) add(m[1],'/'+file.replace(/^.*?(api\/.*)\/route\.(ts|js)$/,'$1'),m[1]);
  const aspBase=code.match(/\[Route\(\s*"([^"]+)"\s*\)\]/)?.[1];
  if(aspBase) for(m of code.matchAll(/\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*"([^"]*)"\s*\))?\]/g)) add(m[1].toUpperCase(),'/'+[aspBase,m[2]].filter(Boolean).join('/'));
  for(m of code.matchAll(/\.route\(\s*"([^"]+)"\s*,\s*(get|post|put|patch|delete)\((\w+)\)/g)) add(m[2].toUpperCase(),m[1],m[3]);
  for(m of code.matchAll(/#\[tauri::command\]\s*(?:pub\s+)?(?:async\s+)?fn\s+(\w+)\s*\(([^)]*)\)/g)) add('COMMAND',m[1],m[1]);
  return out;
}
