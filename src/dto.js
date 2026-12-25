// Deteksi DTO: class/interface/type/record/struct/model + field-nya.
function blocks(code){
  const out=[];
  const re=/(?:export\s+)?(?:class|interface|type|record|struct|data class)\s+(\w+)(?:\s+(?:struct|class))?(?:\s*(?:extends|implements|:|<)[^{=(]*)?\s*(?:\(([^)]*)\))?\s*\{/g;
  let m;
  while((m=re.exec(code))){
    let depth=1,i=re.lastIndex;
    while(i<code.length&&depth){ if(code[i]==='{')depth++; if(code[i]==='}')depth--; i++; }
    out.push({name:m[1],params:m[2]||'',body:code.slice(re.lastIndex,i-1)});
  }
  // Python BaseModel / dataclass
  for(const m of code.matchAll(/class\s+(\w+)\((?:BaseModel|dataclass|TypedDict)[^)]*\):([\s\S]*?)(?=\nclass\s|\n\S|$)/g)) out.push({name:m[1],params:'',body:m[2]});
  return out;
}
function fieldsOf(block){
  const fields=new Map();
  const add=(name,type='')=>{ if(name&&!/^(if|for|while|return|function|constructor)$/.test(name)) fields.set(name,String(type).trim()); };
  // params record/data class/konstruktor DTO
  for(const part of block.params.split(',')){
    const p=part.trim(); if(!p)continue;
    let m=p.match(/(?:public|private|protected|readonly|final|val|var)?\s*([\w<>\[\]?]+)\s+(\w+)/); if(m)add(m[2],m[1]);
    m=p.match(/(\w+)\s*:\s*([\w<>\[\]?| ]+)/); if(m)add(m[1],m[2]);
  }
  for(const line of block.body.split(/[\n;]/)){
    const t=line.trim().replace(/;$/,'');
    let m;
    if(m=t.match(/^@\w+(?:\([^)]*\))?\s*$/)) continue;
    if(m=t.match(/^(?:public|private|protected|readonly|final|late|required)?\s*(\w+)\??\s*:\s*([\w<>\[\]?| ]+)$/)) add(m[1],m[2]); // TS/Nest DTO
    else if(m=t.match(/^(?:public|private|protected)?\s*(?:final\s+)?([\w<>\[\]?]+)\s+(\w+)(?:\s*=.*)?$/)) add(m[2],m[1]); // Java/C#/Dart/PHP typed
    else if(m=t.match(/^(\w+)\s+([\w\[\]*]+)\s+`json:"([^"]+)"/)) add(m[3].split(',')[0],m[2]); // Go struct
    else if(m=t.match(/^(\w+)\s*:\s*([\w<>\[\]?| ]+)(?:\s*=.*)?$/)) add(m[1],m[2]); // Python/Rust-ish
    else if(m=t.match(/^(?:public|private|protected)\s+(?:\?[\w\\]+|[\w\\]+)\s+\$(\w+)/)) add(m[1],''); // PHP
    else if(m=t.match(/^\$(\w+)\s*=/)) add(m[1],'');
    else if(m=t.match(/^['"](\w+)['"]\s*=>/)) add(m[1],''); // Laravel rules array
  }
  // Laravel FormRequest rules / validation array
  for(const m of block.body.matchAll(/['"](\w+)['"]\s*=>\s*['"][^'"]*(?:required|string|numeric|integer|boolean|array|email)/g)) add(m[1],'rule');
  return fields;
}
export function analyzeDtos(code=''){
  const isDtoName=n=>/(Dto|DTO|Request|Response|Payload|Input|Output|Model|Form|Params|Body)$/.test(n);
  return blocks(code)
    .filter(b=>isDtoName(b.name)||/BaseModel|FormRequest/.test(code))
    .map(b=>({name:b.name,fields:[...fieldsOf(b)].map(([name,type])=>({name,type}))}))
    .filter(d=>d.fields.length);
}
export function dtoDiff(before='',after=''){
  const b=new Map(analyzeDtos(before).map(d=>[d.name,new Map(d.fields.map(f=>[f.name,f.type]))]));
  const a=analyzeDtos(after);
  return a.map(d=>{
    const old=b.get(d.name)||new Map();
    return {name:d.name,
      added:d.fields.filter(f=>!old.has(f.name)),
      removed:[...old.keys()].filter(n=>!d.fields.some(f=>f.name===n)),
      typeChanged:d.fields.filter(f=>old.has(f.name)&&old.get(f.name)&&f.type&&old.get(f.name)!==f.type).map(f=>({name:f.name,from:old.get(f.name),to:f.type})),
      fields:d.fields};
  });
}
