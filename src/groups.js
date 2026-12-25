// Grup perubahan terhubung: dalam 1 repo bisa banyak perubahan dari file
// mana pun. Daripada dipilih per file, perubahan dikelompokkan per flow
// yang saling terhubung (deterministik, tanpa AI):
//   function berubah + pemanggil + yang dipanggil + endpoint/command pintu
//   masuk + DTO yang sama + tabel DB/integrasi yang sama.
// Perubahan yang tidak terhubung ke flow mana pun masuk grup "Lainnya".

const bareName = (name = '') => String(name).split('::').pop().split(/\.|->/).pop();
const fileOf = (id = '') => (String(id).includes('::') ? String(id).split('::')[0] : '');
const qualifiedId = (fn) => (fn.file ? `${fn.file}::${bareName(fn.name)}` : bareName(fn.name));
const uniq = (arr) => [...new Set(arr.filter(Boolean))];

// Tabel/collection yang disentuh kode, buat menghubungkan perubahan yang
// menulis ke tabel yang sama walau tidak saling memanggil.
export function tablesOf(code = '') {
  const tables = new Set();
  const add = (t) => { if (t) tables.add(String(t).replace(/['"`]/g, '')); };
  for (const m of code.matchAll(/(?:INSERT INTO|UPDATE|DELETE FROM|FROM|JOIN)\s+['"`]?(\w+)/gi)) add(m[1]);
  for (const m of code.matchAll(/\bdb\.(?:insert|update|delete)\(\s*['"](\w+)['"]/g)) add(m[1]);
  for (const m of code.matchAll(/\.collection\(\s*['"](\w+)['"]\s*\)/g)) add(m[1]);
  for (const m of code.matchAll(/\bfrom\(\s*['"](\w+)['"]\s*\)\s*\.(?:insert|update|delete|upsert)/g)) add(m[1]);
  for (const m of code.matchAll(/\bprisma\.(\w+)\.(?:create|update|delete|upsert)/g)) add(m[1]);
  for (const m of code.matchAll(/\bDB::table\(\s*['"](\w+)['"]\s*\)/g)) add(m[1]);
  return [...tables];
}

// Target integrasi spesifik (kunci cache, nama queue/event) — label generik
// seperti "EMAIL" saja tidak menghubungkan apa pun.
export function integrationTargetsOf(code = '') {
  const targets = new Set();
  for (const m of code.matchAll(/(?:Cache::(?:put|forget|remember)|cache\.(?:set|del)|redis\.(?:set|del))\(\s*['"]([\w:.-]+)['"]/g)) targets.add(`CACHE ${m[1]}`);
  for (const m of code.matchAll(/(?:dispatch|Queue::push|->queue)\(\s*(?:new\s+)?(\w+)/g)) targets.add(`QUEUE ${m[1]}`);
  for (const m of code.matchAll(/(?:event|emit|broadcast)\(\s*(?:new\s+)?['"]?(\w+)/g)) targets.add(`EVENT ${m[1]}`);
  return [...targets];
}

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

const LEVEL = { AMAN: 0, REVIEW: 1, BREAKING: 2 };
function levelOfChanged(fn, hasFieldOrEffect) {
  if (fn.level) return fn.level;
  if (fn.status === 'removed') return 'BREAKING';
  const sig = (fn.changes || []).some((c) => c.field === 'params');
  if (sig || hasFieldOrEffect) return 'REVIEW';
  return 'AMAN';
}

/**
 * changedFunctions: [{name:'file::fn'|'fn', file?, status, changes?, level?}]
 * functions/endpoints: hasil analyzeMulti seluruh repo versi after.
 * fileMeta: { [file]: {fields:[], dtos:[], dbTransactions:[], integrations:[], tables:[], integrationTargets:[]} }
 * changedFiles: semua file berubah (yang tidak punya function berubah -> Lainnya).
 */
export function buildChangeGroups({
  changedFunctions = [],
  functions = [],
  endpoints = [],
  fileMeta = {},
  changedFiles = [],
} = {}) {
  const definitionsByName = new Map();
  for (const fn of functions) {
    const name = bareName(fn.name);
    if (!definitionsByName.has(name)) definitionsByName.set(name, []);
    definitionsByName.get(name).push(fn);
  }
  const fnById = new Map(functions.map((fn) => [qualifiedId(fn), fn]));

  // Call graph dua arah atas seluruh repo after.
  const calleesOf = new Map(); // id -> Set id
  const callersOf = new Map();
  const link = (map, a, b) => { if (!map.has(a)) map.set(a, new Set()); map.get(a).add(b); };
  for (const caller of functions) {
    const callerId = qualifiedId(caller);
    for (const call of caller.calls || []) {
      for (const target of resolveCall(call, caller, definitionsByName)) {
        const targetId = qualifiedId(target);
        if (targetId === callerId) continue;
        link(calleesOf, callerId, targetId);
        link(callersOf, targetId, callerId);
      }
    }
  }

  const nodes = changedFunctions.map((fn) => ({
    ...fn,
    id: fn.file ? `${fn.file}::${bareName(fn.name)}` : (String(fn.name).includes('::') ? fn.name : bareName(fn.name)),
    file: fn.file || fileOf(fn.name),
    name: bareName(fn.name),
  }));
  const nodeIds = new Set(nodes.map((n) => n.id));

  // Union-find antar function berubah.
  const parent = new Map(nodes.map((n) => [n.id, n.id]));
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const reasons = new Map(); // root-ish key pair -> alasan, disimpan per node
  const noteReason = (a, b, why) => {
    for (const id of [a, b]) { if (!reasons.has(id)) reasons.set(id, new Set()); reasons.get(id).add(why); }
  };

  // 1) Saling memanggil langsung, atau berbagi pemanggil/yang-dipanggil yang sama.
  for (const n of nodes) {
    for (const callee of calleesOf.get(n.id) || []) if (nodeIds.has(callee)) { union(n.id, callee); noteReason(n.id, callee, 'saling memanggil'); }
    for (const caller of callersOf.get(n.id) || []) if (nodeIds.has(caller)) { union(n.id, caller); noteReason(n.id, caller, 'saling memanggil'); }
  }
  const shareNeighbor = (map, why) => {
    const byNeighbor = new Map();
    for (const n of nodes) for (const nb of map.get(n.id) || []) {
      if (!byNeighbor.has(nb)) byNeighbor.set(nb, []);
      byNeighbor.get(nb).push(n.id);
    }
    for (const [nb, ids] of byNeighbor) for (let i = 1; i < ids.length; i++) { union(ids[0], ids[i]); noteReason(ids[0], ids[i], `${why} ${bareName(nb)}`); }
  };
  shareNeighbor(callersOf, 'pemanggil sama');
  shareNeighbor(calleesOf, 'memanggil function sama');

  // 2) DTO / tabel DB / target integrasi yang sama antar file berubah.
  const shareMeta = (key, why) => {
    const byValue = new Map();
    for (const n of nodes) for (const v of fileMeta[n.file]?.[key] || []) {
      if (!byValue.has(v)) byValue.set(v, []);
      byValue.get(v).push(n.id);
    }
    for (const [v, ids] of byValue) {
      const distinct = uniq(ids);
      for (let i = 1; i < distinct.length; i++) { union(distinct[0], distinct[i]); noteReason(distinct[0], distinct[i], `${why} ${v}`); }
    }
  };
  shareMeta('dtos', 'DTO sama');
  shareMeta('tables', 'tabel sama');
  shareMeta('integrationTargets', 'integrasi sama');

  // Endpoint pintu masuk per function berubah: handler/process menyentuh
  // function itu atau pemanggilnya (berantai ke atas).
  const ancestorsOf = (id) => {
    const seen = new Set([id]); const queue = [id];
    while (queue.length) for (const c of callersOf.get(queue.shift()) || []) if (!seen.has(c)) { seen.add(c); queue.push(c); }
    return seen;
  };
  const entryPointsOf = (ids) => {
    const reach = new Set();
    for (const id of ids) for (const a of ancestorsOf(id)) reach.add(a);
    const reachNames = new Set([...reach].map(bareName));
    return endpoints
      .filter((ep) => reachNames.has(bareName(ep.handler)) || (ep.process || []).some((c) => reachNames.has(bareName(c))))
      .map((ep) => ({ endpoint: `${ep.method} ${ep.path}`, file: ep.file || '', handler: ep.handler }));
  };

  const components = new Map();
  for (const n of nodes) {
    const root = find(n.id);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(n);
  }

  const groups = [];
  const lonely = [];
  for (const members of components.values()) {
    const ids = members.map((m) => m.id);
    const entryPoints = entryPointsOf(ids);
    const connected = members.length > 1 || entryPoints.length > 0;
    if (!connected) { lonely.push(...members); continue; }
    groups.push(makeGroup(members, entryPoints, { fileMeta, callersOf, calleesOf, nodeIds, reasons }));
  }

  // File berubah tanpa function berubah (config, DTO saja, tidak terparse)
  // ikut Lainnya, kecuali file-nya sudah jadi bagian grup terhubung.
  const groupedFiles = new Set(groups.flatMap((g) => g.files));
  const lonelyFiles = uniq(changedFiles.filter((f) => !groupedFiles.has(f) && !lonely.some((n) => n.file === f)));
  if (lonely.length || lonelyFiles.length) {
    const g = makeGroup(lonely, [], { fileMeta, callersOf, calleesOf, nodeIds, reasons });
    g.id = 'lainnya';
    g.title = 'Lainnya — tidak terhubung ke flow mana pun';
    g.connected = false;
    g.files = uniq([...g.files, ...lonelyFiles]);
    g.fileCount = g.files.length;
    for (const f of lonelyFiles) {
      const meta = fileMeta[f] || {};
      g.fields = uniq([...g.fields, ...(meta.fields || [])]);
      g.dtos = uniq([...g.dtos, ...(meta.dtos || [])]);
      g.dbTransactions = uniq([...g.dbTransactions, ...(meta.dbTransactions || [])]);
      g.integrations = uniq([...g.integrations, ...(meta.integrations || [])]);
      if ((meta.fields?.length || meta.dbTransactions?.length || meta.integrations?.length) && LEVEL[g.verdict] < 1) g.verdict = 'REVIEW';
    }
    groups.push(g);
  }

  groups.sort((a, b) =>
    (a.connected === b.connected ? 0 : a.connected ? -1 : 1) ||
    LEVEL[b.verdict] - LEVEL[a.verdict] ||
    b.changedFunctions.length - a.changedFunctions.length ||
    a.title.localeCompare(b.title));
  return groups;
}

function makeGroup(members, entryPoints, { fileMeta, callersOf, calleesOf, nodeIds, reasons }) {
  const files = uniq(members.map((m) => m.file));
  const metaOf = (key) => uniq(files.flatMap((f) => fileMeta[f]?.[key] || []));
  const fields = metaOf('fields');
  const dbTransactions = metaOf('dbTransactions');
  const integrations = metaOf('integrations');
  const hasEffect = fields.length > 0 || dbTransactions.length > 0 || integrations.length > 0;
  const verdict = members.reduce((acc, m) => {
    const lv = levelOfChanged(m, hasEffect);
    return LEVEL[lv] > LEVEL[acc] ? lv : acc;
  }, 'AMAN');

  // Terdampak: pemanggil berantai yang file-nya tidak ikut berubah.
  const impacted = new Map();
  const queue = members.map((m) => [m.id, 0]);
  const seen = new Set(members.map((m) => m.id));
  while (queue.length) {
    const [cur, depth] = queue.shift();
    for (const caller of callersOf.get(cur) || []) {
      if (seen.has(caller)) continue;
      seen.add(caller);
      if (!nodeIds.has(caller)) impacted.set(caller, { id: caller, name: bareName(caller), file: fileOf(caller), direct: depth === 0 });
      queue.push([caller, depth + 1]);
    }
  }
  // Ke bawah sampai function terakhir: BFS mengikuti yang dipanggil,
  // termasuk helper yang tidak berubah berantai sampai daun. Siklus aman
  // (seen), function berubah dilewati tapi tetap ditelusuri lanjutannya.
  const callees = [];
  {
    const seenDown = new Set(members.map((m) => m.id));
    const queueDown = members.map((m) => [m.id, 0]);
    while (queueDown.length) {
      const [cur, depth] = queueDown.shift();
      for (const callee of calleesOf.get(cur) || []) {
        if (seenDown.has(callee)) continue;
        seenDown.add(callee);
        if (!nodeIds.has(callee)) {
          callees.push({
            id: callee,
            name: bareName(callee),
            file: fileOf(callee),
            depth: depth + 1,
            direct: depth === 0,
            via: cur,
            status: 'tidak berubah',
            leaf: !(calleesOf.get(callee)?.size),
          });
        }
        queueDown.push([callee, nodeIds.has(callee) ? 0 : depth + 1]);
      }
    }
    callees.sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));
  }

  const title = entryPoints[0]?.endpoint
    || (members.length === 1 ? `${members[0].file}::${members[0].name}` : `${members[0].name} + ${members.length - 1} function terhubung`);
  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'grup',
    title,
    connected: true,
    entryPoints,
    changedFunctions: members.map((m) => ({ id: m.id, name: m.name, file: m.file, status: m.status || 'changed' })),
    impactedFunctions: [...impacted.values()],
    callees,
    files,
    fileCount: files.length,
    impactedFiles: uniq([...impacted.values()].map((x) => x.file).filter((f) => f && !files.includes(f))),
    fields,
    dtos: metaOf('dtos'),
    tables: metaOf('tables'),
    dbTransactions,
    integrations,
    verdict,
    reasons: uniq(members.flatMap((m) => [...(reasons.get(m.id) || [])])),
  };
}

// Peringatan pilihan sebagian: grup kepotong kalau ada file terhubung yang
// tidak dipilih — verdict grup tidak bisa disimpulkan dari sebagian saja.
export function partialSelectionWarning(group, selectedFiles) {
  const selected = new Set(selectedFiles);
  const missing = (group.files || []).filter((f) => !selected.has(f));
  if (!missing.length) return null;
  return {
    cut: true,
    missing,
    message: `Grup ini kepotong: ${missing.length} file terhubung tidak dipilih (${missing.join(', ')}) — verdict grup belum bisa disimpulkan dari sebagian saja.`,
  };
}

// Hitung grup langsung dari peta file {path: {before, after}} — dipakai UI
// (contoh multi-flow, scan folder) dan test. CLI memakai buildChangeGroups
// dengan metadata yang sama dari git.
import { analyzeMulti, diff } from './analyzer.js';
import { detectFields } from './fields.js';
import { dtoDiff, analyzeDtos } from './dto.js';
import { sideEffectsOf } from './impact.js';

export function fileMetaOf(before = '', after = '') {
  const bFields = new Set(detectFields(before).map((f) => f.name));
  const fields = detectFields(after).filter((f) => !bFields.has(f.name)).map((f) => f.name);
  const bFx = new Set(sideEffectsOf(before));
  const newFx = sideEffectsOf(after).filter((fx) => !bFx.has(fx));
  const tables = tablesOf(after);
  // Pasangkan operasi ke tabelnya kalau polanya jelas (db.insert('x') dst),
  // supaya INSERT log_diskon tidak tercampur DELETE kupon.
  const specific = [];
  for (const m of after.matchAll(/\bdb\.(insert|update|delete)\(\s*['"](\w+)['"]/g)) specific.push(`${m[1].toUpperCase()} ${m[2]}`);
  for (const m of after.matchAll(/(INSERT INTO|UPDATE|DELETE FROM)\s+['"`]?(\w+)/gi)) specific.push(`${m[1].split(' ')[0].toUpperCase()} ${m[2]}`);
  const bSpecific = new Set([...before.matchAll(/\bdb\.(insert|update|delete)\(\s*['"](\w+)['"]/g)].map((m) => `${m[1].toUpperCase()} ${m[2]}`));
  const dbTransactions = specific.length
    ? uniq(specific).filter((x) => !bSpecific.has(x))
    : newFx.filter((fx) => /INSERT|UPDATE|DELETE/.test(fx)).map((fx) => (tables.length ? `${fx} ${tables.join(', ')}` : fx));
  return {
    fields,
    dtos: analyzeDtos(after).map((d) => d.name),
    dtoChanges: dtoDiff(before, after).flatMap((d) => [
      ...d.added.map((x) => `+${d.name}.${x.name}`),
      ...d.removed.map((x) => `-${d.name}.${x}`),
    ]),
    dbTransactions,
    integrations: newFx.filter((fx) => !/INSERT|UPDATE|DELETE/.test(fx)),
    tables,
    integrationTargets: integrationTargetsOf(after),
  };
}

export function groupsFromFiles(files = {}) {
  const before = { functions: [], endpoints: [] };
  const after = { functions: [], endpoints: [] };
  const fileMeta = {};
  const changedFiles = [];
  for (const [file, pair] of Object.entries(files)) {
    const bCode = pair.before ?? pair.after ?? '';
    const aCode = pair.after ?? '';
    if (bCode !== aCode) changedFiles.push(file);
    fileMeta[file] = fileMetaOf(bCode, aCode);
    for (const [code, bucket] of [[bCode, before], [aCode, after]]) {
      const r = analyzeMulti(code, file);
      bucket.functions.push(...r.functions.map((fn) => ({ ...fn, name: `${file}::${fn.name}` })));
      bucket.endpoints.push(...r.endpoints);
    }
  }
  const result = diff(before, after);
  const afterAll = {
    functions: after.functions.map((fn) => ({ ...fn, name: bareName(fn.name) })),
    endpoints: after.endpoints,
  };
  return buildChangeGroups({
    changedFunctions: result.fnChanges,
    functions: afterAll.functions,
    endpoints: afterAll.endpoints,
    fileMeta,
    changedFiles,
  });
}
