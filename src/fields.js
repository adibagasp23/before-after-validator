// Deteksi field/input yang dibutuhkan function & endpoint, otomatis dari kode.
// Tanpa AI: baca params, req.body.x, request->x, $_POST, destructuring, validasi.
export function detectFields(code){
  const fields=new Map();
  const add=(name,source,required=true,type='string')=>{
    if(!name||name.length>40)return;
    const f=fields.get(name)||{name,sources:[],required:false,type};
    f.sources.push(source);f.required=f.required||required;
    if(type!=='string')f.type=type;fields.set(name,f);};
  let m;
  const pats=[
    [/req(?:uest)?\.body\.(\w+)/g,'req.body'],[/req(?:uest)?\.query\.(\w+)/g,'req.query'],
    [/req(?:uest)?\.params\.(\w+)/g,'req.params'],[/\$request->(?:input\(['"](\w+)['"]\)|(\w+))/g,'$request'],
    [/\$_(?:POST|GET|REQUEST)\[['"](\w+)['"]\]/g,'$_POST/GET'],
    [/request\(\)->(?:input\(['"](\w+)['"]\)|(\w+))/g,'request()'],
    [/\.get\(['"](\w+)['"]\)/g,'.get()'],[/\[['"](\w+)['"]\]/g,'array-access'],
    [/request\.(?:POST|GET|json|form|args)(?:\.get\(\s*['"](\w+)['"]|\[['"](\w+)['"]\])/g,'request.POST/GET/json'],
    [/params\[:(\w+)\]/g,'params[:field]'],
    [/@(?:Body|Query|Param|Headers)\(\s*['"](\w+)['"]\s*\)/g,'NestJS decorator'],
    [/\.Get(?:Int|Bool|String|Float64)\(\s*"(\w+)"\s*\)/g,'Gin Get'],
    [/\binput\.(\w+)/g,'input.field'],
    [/"(\w+)"\s*=>\s*\w+/g,'map field'], 
  ];
  for(const[re,src]of pats){re.lastIndex=0;while((m=re.exec(code)))add(m[1]||m[2],src);}
  // function params: def harga(total: int, opsi: bool), fn hitung(total: i32, opsi: bool)
  for(const fm of code.matchAll(/(?:def|function|fn|func)\s+\w+\s*\(([^)]*)\)/g)){
    for(const part of fm[1].split(',')){
      const name=part.trim().match(/^(?:\$)?(\w+)\s*(?::|=|$)/)?.[1];
      if(name && !['self','request','req','res','conn','c'].includes(name)) add(name,'function params');
    }
  }
  // typed params: int total, boolean opsi, bool opsi, String nama
  for(const tm of code.matchAll(/\b(?:int|long|double|float|boolean|bool|String|string|number|i32|i64|u32|u64)\s+(\w+)\s*(?=[,)])/g)) add(tm[1],'typed params');
  // destructuring: const {nama, email} = req.body
  const dre=/const\s*\{([^}]+)\}\s*=\s*(?:await\s+)?(?:req|request)(?:\.json\(\))?/g;
  while((m=dre.exec(code)))m[1].split(',').forEach(p=>add(p.split(':')[0].trim(),'destructuring'));
  // validasi Laravel: 'nama' => 'required|string', 'umur' => 'required|integer'
  const vre=/['"](\w+)['"]\s*=>\s*['"]([^'"]+)['"]/g;
  while((m=vre.exec(code))){if(/required|nullable|string|integer|numeric|boolean|email|array/.test(m[2])){
    const t=/integer|numeric/.test(m[2])?'number':/boolean/.test(m[2])?'boolean':/array/.test(m[2])?'array':'string';
    add(m[1],'validasi',/required/.test(m[2]),t);}}
  // zod / yup: nama: z.string(), umur: z.number()
  const zre=/(\w+)\s*:\s*z\.(string|number|boolean|array)/g;
  while((m=zre.exec(code)))add(m[1],'zod',true,m[2]==='number'?'number':m[2]);
  // tebak tipe dari nama field
  for(const f of fields.values()){
    if(f.type==='string'){
      if(/^(id|.*_id|qty|jumlah|umur|age|total|harga|price|amount|diskon|stok|count)$/i.test(f.name))f.type='number';
      else if(/^(is_|has_|aktif|active|status_bool)/i.test(f.name))f.type='boolean';
      else if(/items|list|array/i.test(f.name))f.type='array';
      else if(/email/i.test(f.name))f.type='email';
    }}
  return[...fields.values()];
}
export function sampleValue(f){
  return f.type==='number'?100:f.type==='boolean'?true:f.type==='array'?[{harga:100},{harga:50}]
    :f.type==='email'?'tes@example.com':'tes_'+f.name;
}
export function buildTestInput(fields){
  const o={};for(const f of fields)o[f.name]=sampleValue(f);return o;
}
