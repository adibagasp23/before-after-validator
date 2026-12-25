// Dampak berantai: function berubah -> semua pemanggilnya (transitif) ikut discan.
// Semua efek samping ditampilkan, bukan cuma return: insert/update/delete,
// email, cache, queue, file, HTTP keluar, event.
export const SIDE_EFFECTS=[
  [/\.insert\(|db_insert|dbInsert|::create\(|->create\(|\.objects\.create\(|\.create!\(|INSERT INTO|\.save\(|prisma\.\w+\.create/i,'INSERT'],
  [/\.update\(|::where.*->update|UPDATE \w+ SET|prisma\.\w+\.update/i,'UPDATE'],
  [/\.delete\(|::destroy|DELETE FROM|prisma\.\w+\.delete/i,'DELETE'],
  [/Mail::|kirimEmail|sendMail|nodemailer|\.sendMail/i,'EMAIL'],
  [/Cache::|cache\.|redis\./i,'CACHE'],
  [/dispatch\(|Queue::|->queue\(|jobs?\./i,'QUEUE'],
  [/Storage::|writeFile|fs\.write/i,'FILE'],
  [/axios\.|fetch\(|Http::|Guzzle/i,'HTTP-KELUAR'],
  [/event\(|emit\(|broadcast/i,'EVENT'],
  [/FirebaseFirestore\.instance\.collection\([^)]*\)\.add|\.collection\([^)]*\)\.add/i,'INSERT'],
  [/DB::transaction|beginTransaction/i,'TRANSACTION'],
];
export function sideEffectsOf(code){
  return SIDE_EFFECTS.filter(([re])=>re.test(code)).map(([,label])=>label);
}
export function callGraph(functions){
  const g={};for(const f of functions)g[f.name]=f.calls||[];return g;
}
export function impactedBy(changedNames,functions){
  const g=callGraph(functions);
  const callers={};
  for(const[fn,calls]of Object.entries(g))for(const c of calls)(callers[c]??=[]).push(fn);
  const impacted=new Map();const queue=changedNames.map(n=>[n,[n]]);
  while(queue.length){const[cur,path]=queue.shift();
    for(const caller of callers[cur]||[]){
      if(impacted.has(caller))continue;
      impacted.set(caller,{name:caller,via:path});queue.push([caller,[caller,...path]]);}}
  return[...impacted.values()];
}


const bareName = (name='') => String(name).split('::').pop().split(/\.|->/).pop();
const qualifiedId = (fn) => fn.file ? `${fn.file}::${bareName(fn.name)}` : bareName(fn.name);

function resolveCall(call, caller, definitionsByName) {
  const match = String(call).match(/^(?:(\w+)(\.|::|->))?(\w+)$/);
  if (!match) return [];
  const [, qualifier, , name] = match;
  const candidates = definitionsByName.get(name) || [];
  if (!candidates.length) return [];
  const sameFile = candidates.filter((fn) => fn.file && fn.file === caller.file);
  if (qualifier && ['this', '$this', 'self', 'static'].includes(qualifier)) return sameFile;
  if (qualifier) {
    const q = qualifier.toLowerCase();
    const byPath = candidates.filter((fn) => (fn.file || '').toLowerCase().includes(q));
    if (byPath.length) return byPath;
  }
  if (!qualifier && sameFile.length) return sameFile;
  return candidates;
}

/**
 * Dampak lintas file/modul: function core yang berubah dicari pemanggilnya
 * di seluruh repo (bukan hanya file yang ikut berubah), lalu diteruskan
 * berantai ke pemanggil dari pemanggilnya.
 * changedNames boleh qualified (`core/pricing.js::hitungDiskon`) atau nama saja.
 * functions/endpoints adalah hasil analyzeMulti dari SEMUA file versi after.
 */
export function impactedAcrossModules(changedNames, functions, endpoints = []) {
  const definitionsByName = new Map();
  for (const fn of functions) {
    const name = bareName(fn.name);
    if (!definitionsByName.has(name)) definitionsByName.set(name, []);
    definitionsByName.get(name).push(fn);
  }

  const changedIds = new Set();
  for (const changed of changedNames) {
    if (String(changed).includes('::') && String(changed).includes('/')) changedIds.add(changed);
    else for (const fn of definitionsByName.get(bareName(changed)) || []) changedIds.add(qualifiedId(fn));
  }

  // Reverse call graph: definisi yang dipanggil -> function pemanggilnya.
  const callersOf = new Map();
  for (const caller of functions) {
    for (const call of caller.calls || []) {
      for (const target of resolveCall(call, caller, definitionsByName)) {
        const targetId = qualifiedId(target);
        if (targetId === qualifiedId(caller)) continue;
        if (!callersOf.has(targetId)) callersOf.set(targetId, []);
        const list = callersOf.get(targetId);
        if (!list.some((fn) => qualifiedId(fn) === qualifiedId(caller))) list.push(caller);
      }
    }
  }

  const impacted = new Map();
  const queue = [...changedIds].map((id) => [id, [id]]);
  while (queue.length) {
    const [current, path] = queue.shift();
    for (const caller of callersOf.get(current) || []) {
      const id = qualifiedId(caller);
      if (changedIds.has(id) || impacted.has(id)) continue;
      const entry = {
        name: bareName(caller.name),
        file: caller.file || '',
        id,
        direct: path.length === 1,
        via: path,
      };
      impacted.set(id, entry);
      queue.push([id, [id, ...path]]);
    }
  }

  const impactedNames = new Set([
    ...[...changedIds].map(bareName),
    ...[...impacted.values()].map((x) => x.name),
  ]);
  const impactedEndpoints = endpoints
    .filter((ep) => impactedNames.has(bareName(ep.handler)) ||
      (ep.process || []).some((call) => impactedNames.has(bareName(call))))
    .map((ep) => ({
      endpoint: `${ep.method} ${ep.path}`,
      file: ep.file || '',
      handler: ep.handler,
    }));

  return { functions: [...impacted.values()], endpoints: impactedEndpoints };
}
