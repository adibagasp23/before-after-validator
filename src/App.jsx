import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Menu, X, Play, ChevronRight, FileCode2, GitBranch, ArrowLeftRight, TriangleAlert, Home, Search, Plus, Star, Clock3, Copy, Download, Pin, RotateCcw, FolderPlus } from 'lucide-react';
import { CASES, defaultInputs, branchOf, refsOf, inputsFor, stageOf, STAGE_ORDER, makeScannedCase } from './case-data.js';
import { analyzeMulti } from './analyzer.js';
import { detectFields } from './fields.js';
import { sideEffectsOf } from './impact.js';
import { vibeChecklist, edgeCases, curlExample, fixPrompt, commitReport } from './vibe.js';
import { flutterDiff } from './flutter.js';
import { dtoDiff } from './dto.js';
import { groupsFromFiles, partialSelectionWarning } from './groups.js';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Combobox } from '@/components/ui/combobox';
import { siRust, siPhp, siLaravel, siDart, siJavascript, siTypescript, siReact, siTauri, siPython, siGo, siOpenjdk, siSharp, siRuby, siKotlin, siSwift, siC, siCplusplus, siGnubash, siElixir, siElm, siLua, siApple, siOcaml, siRescript, siScala, siSolidity, siVuedotjs, siZig, siExpress, siFastapi, siFlask, siGin, siSpring, siDjango, siRubyonrails, siNestjs, siNextdotjs, siDotnet, siPhoenixframework, siFlutter, siFirebase } from 'simple-icons';

import rustBefore from '../cases/case-rust/src/main.before.rs?raw';
import rustAfter from '../cases/case-rust/src/main.rs?raw';
import phpBefore from '../cases/case-php/src/registrasi.before.php?raw';
import phpAfter from '../cases/case-php/src/registrasi.php?raw';
import laravelBefore from '../cases/case-laravel/src/TransaksiController.before.php?raw';
import laravelAfter from '../cases/case-laravel/src/TransaksiController.php?raw';
import dartBefore from '../cases/case-dart/src/transaksi.before.dart?raw';
import dartAfter from '../cases/case-dart/src/transaksi.dart?raw';
import jsBefore from '../cases/case-vibe-code/src/transaksi.before.js?raw';
import jsAfter from '../cases/case-vibe-code/src/transaksi.js?raw';
import tsBefore from '../cases/case-typescript/src/checkout.before.ts?raw';
import tsAfter from '../cases/case-typescript/src/checkout.ts?raw';
import corePricingBefore from '../cases/case-core-modul/core/pricing.before.js?raw';
import corePricingAfter from '../cases/case-core-modul/core/pricing.js?raw';
import coreApi from '../cases/case-core-modul/api.js?raw';
import coreOrder from '../cases/case-core-modul/modules/order.js?raw';
import corePromo from '../cases/case-core-modul/modules/promo.js?raw';
import coreInvoice from '../cases/case-core-modul/modules/invoice.js?raw';
import mfRoutes from '../cases/case-multi-flow/api/routes.js?raw';
import mfPricingBefore from '../cases/case-multi-flow/core/pricing.before.js?raw';
import mfPricingAfter from '../cases/case-multi-flow/core/pricing.js?raw';
import mfDiskonHelper from '../cases/case-multi-flow/core/diskon-helper.js?raw';
import mfOrderBefore from '../cases/case-multi-flow/modules/order.before.js?raw';
import mfOrderAfter from '../cases/case-multi-flow/modules/order.js?raw';
import mfInvoice from '../cases/case-multi-flow/modules/invoice.js?raw';
import mfOngkirBefore from '../cases/case-multi-flow/modules/ongkir.before.js?raw';
import mfOngkirAfter from '../cases/case-multi-flow/modules/ongkir.js?raw';
import mfFormatBefore from '../cases/case-multi-flow/util/format.before.js?raw';
import mfFormatAfter from '../cases/case-multi-flow/util/format.js?raw';

// Contoh 1 repo banyak flow: grup dihitung engine dari file asli
// cases/case-multi-flow (bukan repository ke-43 di Beranda).
const MULTI_FLOW_GROUPS = groupsFromFiles({
  'api/routes.js': { after: mfRoutes },
  'core/pricing.js': { before: mfPricingBefore, after: mfPricingAfter },
  'core/diskon-helper.js': { after: mfDiskonHelper },
  'modules/order.js': { before: mfOrderBefore, after: mfOrderAfter },
  'modules/invoice.js': { after: mfInvoice },
  'modules/ongkir.js': { before: mfOngkirBefore, after: mfOngkirAfter },
  'util/format.js': { before: mfFormatBefore, after: mfFormatAfter },
});

const CODE = {
  'case-rust': [rustBefore, rustAfter],
  'case-php': [phpBefore, phpAfter],
  'case-laravel': [laravelBefore, laravelAfter],
  'case-dart': [dartBefore, dartAfter],
  'case-vibe-code': [jsBefore, jsAfter],
  'case-typescript': [tsBefore, tsAfter],
  'case-core-modul': [corePricingBefore, corePricingAfter],
};

// Isi file per branch: master = *.before.*, develop = tahap tengah,
// feature/refactor & working tree = file final yang sama. Editan manual
// (Tempel kode) menimpa isi branch yang sedang dipilih.
const codeFor = (c, branchId, overrides) => {
  const edited = overrides[c.id]?.[branchId];
  if (edited !== undefined) return edited;
  const stage = stageOf(c, branchId);
  if (stage === 'develop') return c.developCode;
  if (!CODE[c.id]) return stage === 'master' ? c.masterCode : c.afterCode;
  return CODE[c.id][stage === 'master' ? 0 : 1];
};

const TECH = {
  'case-rust': [[siRust, 'Rust']],
  'case-php': [[siPhp, 'PHP']],
  'case-laravel': [[siLaravel, 'Laravel'], [siPhp, 'PHP']],
  'case-dart': [[siDart, 'Dart']],
  'case-vibe-code': [[siJavascript, 'JavaScript']],
  'case-typescript': [[siTypescript, 'TypeScript']],
  'case-core-modul': [[siJavascript, 'JavaScript']],
  'case-python': [[siPython,'Python']],
  'case-go': [[siGo,'Go']],
  'case-java': [[siOpenjdk,'Java']],
  'case-csharp': [[siSharp,'C#']],
  'case-ruby': [[siRuby,'Ruby']],
  'case-kotlin': [[siKotlin,'Kotlin']],
  'case-swift': [[siSwift,'Swift']],
  'case-c': [[siC,'C']],
  'case-cpp': [[siCplusplus,'C++']],
  'case-bash': [[siGnubash,'Bash']],
  'case-elixir': [[siElixir,'Elixir']],
  'case-elm': [[siElm,'Elm']],
  'case-lua': [[siLua,'Lua']],
  'case-objc': [[siApple,'Objective-C']],
  'case-ocaml': [[siOcaml,'OCaml']],
  'case-rescript': [[siRescript,'ReScript']],
  'case-scala': [[siScala,'Scala']],
  'case-solidity': [[siSolidity,'Solidity']],
  'case-vue': [[siVuedotjs,'Vue'],[siJavascript,'JavaScript']],
  'case-zig': [[siZig,'Zig']],
  'case-express': [[siExpress,'Express'],[siJavascript,'JavaScript']],
  'case-fastapi': [[siFastapi,'FastAPI'],[siPython,'Python']],
  'case-flask': [[siFlask,'Flask'],[siPython,'Python']],
  'case-gin': [[siGin,'Gin'],[siGo,'Go']],
  'case-spring': [[siSpring,'Spring'],[siOpenjdk,'Java']],
  'case-django': [[siDjango,'Django'],[siPython,'Python']],
  'case-rails': [[siRubyonrails,'Rails'],[siRuby,'Ruby']],
  'case-nestjs': [[siNestjs,'NestJS'],[siTypescript,'TypeScript']],
  'case-nextjs': [[siNextdotjs,'Next.js'],[siReact,'React']],
  'case-aspnet': [[siDotnet,'ASP.NET'],[siSharp,'C#']],
  'case-axum': [[siRust,'Axum / Rust']],
  'case-phoenix': [[siPhoenixframework,'Phoenix'],[siElixir,'Elixir']],
  'case-flutter': [[siFlutter,'Flutter'],[siDart,'Dart'],[siFirebase,'Firebase']],
  'case-react': [[siReact,'React'],[siTypescript,'TypeScript']],
  'case-tauri': [[siTauri,'Tauri'],[siRust,'Rust'],[siReact,'React']],
};
function TechIcons({ caseId, size = 18 }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5">
      {(TECH[caseId] || []).map(([icon, label]) => (
        <span key={label} title={label} className="inline-flex items-center justify-center rounded-md border border-zinc-200 bg-white p-1">
          <svg role="img" aria-label={label} viewBox="0 0 24 24" width={size} height={size} fill={`#${icon.hex}`}><path d={icon.path} /></svg>
        </span>
      ))}
    </span>
  );
}
function BrandIcon({ icon, label, size = 16 }) {
  return <svg role="img" aria-label={label} title={label} viewBox="0 0 24 24" width={size} height={size} fill={`#${icon.hex}`}><path d={icon.path} /></svg>;
}

const verdictClass = (v) =>
  v === 'BREAKING'
    ? 'bg-zinc-900 text-white border-zinc-900'
    : v === 'REVIEW'
      ? 'bg-white text-zinc-900 border-zinc-400'
      : 'bg-zinc-100 text-zinc-700 border-zinc-200';

const verdictLabel = (v) => (v === 'REVIEW' ? 'PERLU REVIEW' : v);
const FRAMEWORK_IDS = new Set(['case-laravel','case-vue','case-express','case-fastapi','case-flask','case-gin','case-spring','case-django','case-rails','case-nestjs','case-nextjs','case-aspnet','case-axum','case-phoenix','case-flutter','case-react','case-tauri']);
const groupOf = (c) => c.id === 'case-core-modul' ? 'lintas' : FRAMEWORK_IDS.has(c.id) ? 'framework' : c.id.startsWith('folder-') ? 'saya' : 'bahasa';
const spanDisplayName = (s) => {
  let n = s.name.replace(/\s*\([^)]*\)$/, '');
  if (n.includes('::')) n = n.split('::').pop();
  if (s.kind === 'function' && !n.endsWith('()')) n += '()';
  return n;
};
const fileModuleCounts = (c) => c.id === 'case-core-modul' ? [5, 4] : [1, 1];

function Sidebar({ collapsed, view, onHome, recent, favorites, onPick, verdictCounts, totalCards, onAddFolder }) {
  return (
    <div className="flex h-full flex-col bg-white">
      <div className={`border-b border-zinc-200 px-4 py-4 ${collapsed ? 'text-center' : ''}`}>
        {collapsed ? (
          <span className="text-sm font-bold">B/A</span>
        ) : (
          <>
            <div className="text-base font-bold leading-tight">before/after</div>
            <div className="text-xs text-zinc-500">trace diff · deterministik, tanpa AI</div>
          </>
        )}
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-2">
        {!collapsed && <div className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">NAVIGASI</div>}
        <button onClick={onHome} title="Beranda" className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm ${view === 'home' ? 'bg-zinc-900 text-white' : 'text-zinc-700 hover:bg-zinc-100'} ${collapsed ? 'justify-center' : ''}`}>
          <Home className="h-4 w-4 shrink-0" aria-hidden />
          {!collapsed && <><span className="font-medium">Beranda</span><span className="ml-auto rounded-full border border-zinc-300 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700">{totalCards} card</span></>}
        </button>
        {!collapsed && (
          <>
            <div className="px-2.5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Terakhir dibuka <span className="normal-case tracking-normal">{recent.length}/3</span></div>
            {recent.length === 0 && <p className="px-2.5 py-1 text-xs text-zinc-500">Belum ada repository dibuka.</p>}
            {recent.slice(0, 3).map((c) => (
              <button key={c.id} onClick={() => onPick(c.id)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-100">
                <TechIcons caseId={c.id} size={14} />
                <span className="min-w-0"><span className="block truncate font-mono text-[13px]">{c.repo}</span><span className="block truncate text-xs text-zinc-500">{c.lang}</span></span>
              </button>
            ))}
            <div className="px-2.5 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Favorit <span className="normal-case tracking-normal">{favorites.length}/3</span></div>
            {favorites.length === 0 ? (
              <p className="px-2.5 py-1 text-xs text-zinc-500">Belum ada favorit. Pin dari card di Beranda.</p>
            ) : favorites.slice(0, 3).map((c) => (
              <button key={c.id} onClick={() => onPick(c.id)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm text-zinc-700 hover:bg-zinc-100">
                <TechIcons caseId={c.id} size={14} />
                <span className="min-w-0"><span className="block truncate font-mono text-[13px]">{c.repo}</span><span className="block truncate text-xs text-zinc-500">{c.lang}</span></span>
              </button>
            ))}
            <div className="mx-2.5 mt-4 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">Ringkasan verdict</div>
              <div className="mt-1.5 space-y-1 text-xs text-zinc-700">
                <div className="flex justify-between"><span>AMAN</span><strong>{verdictCounts.AMAN || 0}</strong></div>
                <div className="flex justify-between"><span>PERLU REVIEW</span><strong>{verdictCounts.REVIEW || 0}</strong></div>
                <div className="flex justify-between"><span>BREAKING</span><strong>{verdictCounts.BREAKING || 0}</strong></div>
              </div>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-zinc-200" aria-hidden>
                <span className="bg-emerald-500" style={{ width: `${((verdictCounts.AMAN||0)/Math.max(totalCards,1))*100}%` }} />
                <span className="bg-amber-500" style={{ width: `${((verdictCounts.REVIEW||0)/Math.max(totalCards,1))*100}%` }} />
                <span className="bg-zinc-900" style={{ width: `${((verdictCounts.BREAKING||0)/Math.max(totalCards,1))*100}%` }} />
              </div>
            </div>
            <button onClick={onAddFolder} className="mt-3 flex w-full items-center gap-2.5 rounded-md border border-zinc-200 px-2.5 py-2 text-left text-sm font-medium text-zinc-700 hover:bg-zinc-100">
              <FolderPlus className="h-4 w-4 shrink-0" aria-hidden /> Tambah dari folder
            </button>
          </>
        )}
      </nav>
      {!collapsed && (
        <div className="border-t border-zinc-200 px-4 py-3 text-xs text-zinc-500">
          <span className="flex flex-wrap items-center gap-2">
            <span>{totalCards} repository · tampilan sama sidebar Muse · data 26 Des 2026</span>
            <button onClick={() => window.location.reload()} className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 font-medium text-zinc-700 hover:bg-zinc-100">
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Muat ulang
            </button>
          </span>
          <span className="mt-2 flex items-center gap-2">
            <BrandIcon icon={siTauri} label="Tauri" />
            <BrandIcon icon={siRust} label="Rust" />
            <BrandIcon icon={siReact} label="React" />
            <span>Tauri · Rust · React · shadcn/ui</span>
          </span>
        </div>
      )}
    </div>
  );
}

function SideDetail({ label, data }) {
  return (
    <div className="min-w-0 px-3 py-2.5">
      <div className="pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{label}</div>
      <dl className="space-y-1 font-mono text-xs">
        {Object.entries(data.attrs).map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="shrink-0 text-zinc-500">{k}</dt>
            <dd className="min-w-0 break-all text-zinc-900">{String(v)}</dd>
          </div>
        ))}
      </dl>
      {data.logs.length > 0 && (
        <pre className="mt-2 overflow-x-auto rounded-md bg-zinc-50 p-2 font-mono text-xs text-zinc-800">
          {data.logs.join('\n')}
        </pre>
      )}
    </div>
  );
}

// Trace waterfall ala OpenTelemetry, sama seperti sidebar Space:
// dot + badge SERVER/INTERNAL/CLIENT, nama, badge langsung/berantai,
// badge TERDAMPAK/BERUBAH/BARU, bar berwarna berlabel di grid persen.
const otelKind = (s) =>
  s.kind === 'endpoint' ? 'SERVER'
    : ['db', 'log', 'mail'].includes(s.kind) ? 'CLIENT'
      : 'INTERNAL';
const spanAbsent = (sideData) =>
  sideData?.attrs?.['span.status'] === 'tidak ada di branch ini';
function spanStatus(s) {
  if (s.status) return s.status;
  const bAbsent = spanAbsent(s.before); const aAbsent = spanAbsent(s.after);
  if (bAbsent && !aAbsent) return 'BARU';
  if (!bAbsent && aAbsent) return 'HILANG';
  const same = JSON.stringify(s.before) === JSON.stringify(s.after);
  if (same) return null;
  const dampak = `${s.before?.attrs?.dampak || ''} ${s.after?.attrs?.dampak || ''}`;
  if (/terdampak|pemanggil/i.test(dampak) && s.before?.attrs?.['fn.params'] === s.after?.attrs?.['fn.params']) return 'TERDAMPAK';
  return 'BERUBAH';
}
function spanRelation(s) {
  if (s.relation) return s.relation;
  const dampak = `${s.before?.attrs?.dampak || ''} ${s.after?.attrs?.dampak || ''}`;
  if (/langsung/i.test(dampak)) return 'langsung';
  if (/berantai/i.test(dampak)) return 'berantai';
  return null;
}
const statusBadgeClass = (st) =>
  st === 'BARU' ? 'border-green-300 bg-green-50 text-green-700'
    : st === 'HILANG' ? 'border-red-300 bg-red-50 text-red-700'
      : 'border-amber-300 bg-amber-50 text-amber-800';
function SpanRow({ s, open, onToggle }) {
  const otel = otelKind(s);
  const status = spanStatus(s);
  const relation = spanRelation(s);
  const isInsert = /insert|create/i.test(s.name);
  const isDelete = /delete|destroy/i.test(s.name);
  const dotClass = otel === 'CLIENT'
    ? (isDelete ? 'bg-red-600' : isInsert ? 'bg-green-600' : 'bg-blue-600')
    : 'bg-zinc-800';
  const kindBadgeClass = otel === 'SERVER'
    ? 'border-zinc-900 bg-zinc-900 text-white'
    : otel === 'CLIENT'
      ? 'border-blue-300 bg-blue-50 text-blue-700'
      : 'border-zinc-300 bg-zinc-100 text-zinc-700';
  const barClass = otel === 'SERVER' ? 'bg-zinc-900'
    : otel === 'CLIENT'
      ? (isDelete ? 'bg-red-600' : isInsert ? 'bg-green-600' : 'bg-blue-600')
      : 'bg-zinc-700';
  const barRing = status === 'BARU' ? 'ring-2 ring-green-500'
    : status === 'HILANG' ? 'ring-2 ring-red-500'
      : status ? 'ring-2 ring-amber-500' : '';
  return (
    <div className="border-b border-zinc-100 last:border-b-0">
      <button
        onClick={onToggle}
        aria-expanded={open}
        className="grid w-full grid-cols-[minmax(430px,1.15fr)_minmax(360px,1fr)] items-center gap-3 px-3 py-2 text-left hover:bg-zinc-50"
      >
        <span
          className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm"
          style={{ paddingLeft: `${s.depth * 22}px` }}
        >
          <ChevronRight
            className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`}
            aria-hidden
          />
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} aria-hidden />
          <span className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-bold tracking-wide ${kindBadgeClass}`}>{otel}</span>
          <span title={s.name} className="min-w-0 break-all font-mono text-[13px] leading-snug text-zinc-900">{spanDisplayName(s)}</span>
          {relation && (
            <span className="shrink-0 rounded-full border border-zinc-300 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-700">{relation}</span>
          )}
          {status && (
            <span className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tracking-wide ${statusBadgeClass(status)}`}>{status}</span>
          )}
        </span>
        <span className="relative block h-6 overflow-hidden rounded-md bg-zinc-100">
          {[25, 50, 75].map((x) => (
            <span key={x} className="absolute top-0 h-full w-px bg-zinc-200" style={{ left: `${x}%` }} aria-hidden />
          ))}
          <span
            className={`absolute top-0 flex h-6 items-center overflow-hidden rounded-md px-2 font-mono text-[11px] font-bold tracking-wide text-white ${barClass} ${barRing}`}
            style={{ left: `${s.start}%`, width: `${Math.max(s.width, 4)}%` }}
          >
            {otel}
          </span>
        </span>
      </button>
      {open && (
        <div className="border-t border-zinc-100 bg-white">
          <div className="grid grid-cols-2 divide-x divide-zinc-200">
            <SideDetail label="Before" data={s.before} />
            <SideDetail label="After" data={s.after} />
          </div>
        </div>
      )}
    </div>
  );
}


// Grup perubahan terhubung: card per flow, klik untuk detail + checkbox
// per file/function. Pilihan sebagian -> peringatan grup kepotong.
function GroupPanel({ groups, title, note }) {
  const [openId, setOpenId] = useState(null);
  const [mode, setMode] = useState('grup');
  const [unchecked, setUnchecked] = useState(() => new Set());
  const toggleFn = (id) => setUnchecked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const toggleFile = (g, file) => {
    const fns = g.changedFunctions.filter((f) => f.file === file);
    const allOff = fns.every((f) => unchecked.has(f.id));
    setUnchecked((prev) => { const next = new Set(prev); for (const f of fns) { if (allOff) next.delete(f.id); else next.add(f.id); } return next; });
  };
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="text-sm">{title}</CardTitle>
        <span className="flex shrink-0 gap-1">
          {[['grup', 'Per grup'], ['file', 'Per file']].map(([m, label]) => (
            <Button key={m} variant={mode === m ? 'default' : 'outline'} size="sm" onClick={() => setMode(m)}>{label}</Button>
          ))}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        {note && <p className="text-xs text-zinc-500">{note}</p>}
        {mode === 'file' ? (
          <ul className="space-y-1 font-mono text-[13px]">
            {groups.flatMap((g) => g.files.map((f) => (
              <li key={g.id + f} className="flex flex-wrap gap-x-3"><span>{f}</span><span className="text-zinc-500">→ {g.title}</span></li>
            )))}
          </ul>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {groups.map((g) => {
              const selectedFiles = g.files.filter((f) => g.changedFunctions.filter((fn) => fn.file === f).every((fn) => !unchecked.has(fn.id)));
              const warn = partialSelectionWarning(g, selectedFiles);
              const open = openId === g.id;
              return (
                <div key={g.id} className={`rounded-xl border bg-white p-4 ${open ? 'border-zinc-900 sm:col-span-2 lg:col-span-3' : 'border-zinc-200'}`}>
                  <button onClick={() => setOpenId(open ? null : g.id)} className="w-full text-left" aria-expanded={open}>
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 truncate font-mono text-sm font-semibold">{g.title}</span>
                      <Badge className={verdictClass(g.verdict)}>{verdictLabel(g.verdict)}</Badge>
                    </div>
                    <div className="mt-2 space-y-1 text-xs text-zinc-600">
                      <div>{g.fileCount} file berubah{g.impactedFiles.length ? ` · terdampak: ${g.impactedFiles.join(', ')}` : ''}</div>
                      <div>Field baru: <span className="font-mono">{g.fields.map((f) => '+' + f).join(', ') || 'tidak ada'}</span></div>
                      <div>Transaksi DB: <span className="font-mono">{g.dbTransactions.join(' · ') || 'tidak ada'}</span></div>
                      {g.integrations.length > 0 && <div>Integrasi: <span className="font-mono">{g.integrations.join(' · ')}</span></div>}
                    </div>
                  </button>
                  {open && (
                    <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 text-sm">
                      {g.reasons.length > 0 && <p className="text-xs text-zinc-500">Terhubung karena: {g.reasons.join('; ')}</p>}
                      {g.files.map((file) => (
                        <div key={file}>
                          <label className="flex items-center gap-2 font-mono text-[13px] font-medium">
                            <input type="checkbox" checked={selectedFiles.includes(file)} onChange={() => toggleFile(g, file)} />
                            {file}
                          </label>
                          <div className="ml-6 space-y-1">
                            {g.changedFunctions.filter((fn) => fn.file === file).map((fn) => (
                              <label key={fn.id} className="flex items-center gap-2 font-mono text-xs text-zinc-700">
                                <input type="checkbox" checked={!unchecked.has(fn.id)} onChange={() => toggleFn(fn.id)} />
                                {fn.name}() · {fn.status}
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      {g.impactedFunctions.length > 0 && (
                        <p className="text-xs text-zinc-600">Terdampak, file tidak berubah: <span className="font-mono">{g.impactedFunctions.map((f) => `${f.file}::${f.name}`).join(', ')}</span></p>
                      )}
                      {g.callees?.length > 0 && (
                        <div className="text-xs text-zinc-600">
                          <p>Ke bawah sampai function terakhir:</p>
                          <ul className="mt-1 space-y-1 font-mono">
                            {g.callees.map((f) => (
                              <li key={f.id} style={{ marginLeft: `${(f.depth - 1) * 16}px` }}>
                                {'→ '}{f.file}::{f.name}() · tidak berubah · {f.direct ? 'langsung' : `berantai tingkat ${f.depth}`}{f.leaf ? ' · function terakhir' : ''}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {warn && (
                        <p className="flex items-start gap-2 break-words rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 [overflow-wrap:anywhere]">
                          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{warn.message}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function App() {
  // Default membuka case-core-modul, sama seperti sidebar.
  const [activeId, setActiveId] = useState('case-core-modul');
  const [view, setView] = useState('home');
  const [lastOpened, setLastOpened] = useState(null);
  const [recentIds, setRecentIds] = useState([]); // mulai kosong seperti sidebar; favorit/riwayat tetap localStorage
  const [favoriteIds, setFavoriteIds] = useState(() => { try { return JSON.parse(localStorage.getItem('bav-favorites') || '[]'); } catch { return []; } });
  const [repoSearch, setRepoSearch] = useState('');
  const [homeFilter, setHomeFilter] = useState('semua');
  const [vibeTab, setVibeTab] = useState(2);
  const [scannedCases, setScannedCases] = useState([]);
  const [focusMode, setFocusMode] = useState(false);
  const [history, setHistory] = useState(() => { try { return JSON.parse(localStorage.getItem('bav-history') || '[]'); } catch { return []; } });
  const [baselines, setBaselines] = useState(() => { try { return JSON.parse(localStorage.getItem('bav-baselines') || '{}'); } catch { return {}; } });
  const [watching, setWatching] = useState('');
  const watchHandleRef = useRef(null);
  const folderInputRef = useRef(null);
  const allCases = useMemo(() => [...CASES, ...scannedCases], [scannedCases]);
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [vals, setVals] = useState(() => defaultInputs(CASES.find((c) => c.id === 'case-core-modul')));
  const [result, setResult] = useState(null);
  const [openSpans, setOpenSpans] = useState(() => new Set());
  // Pilihan branch tersimpan per case; default master -> working tree.
  const [branchSel, setBranchSel] = useState({});
  // Editan Tempel kode tersimpan per case per branch.
  const [codeOverrides, setCodeOverrides] = useState({});

  const active = useMemo(() => allCases.find((c) => c.id === activeId) || CASES[0], [allCases, activeId]);
  const recent = recentIds.map((id) => allCases.find((c) => c.id === id)).filter(Boolean);
  const favorites = favoriteIds.map((id) => allCases.find((c) => c.id === id)).filter(Boolean);
  const verdictCounts = allCases.reduce((acc, c) => { const v = c.run(defaultInputs(c), 'master', 'working-tree').verdict; acc[v] = (acc[v] || 0) + 1; return acc; }, {});
  const toggleFavorite = (id) => setFavoriteIds((prev) => { const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev].slice(0, 3); localStorage.setItem('bav-favorites', JSON.stringify(next)); return next; });
  const sel = branchSel[active.id] || { before: 'master', after: 'working-tree' };
  const beforeBranch = branchOf(active, sel.before);
  const afterBranch = branchOf(active, sel.after);
  const codeBefore = codeFor(active, sel.before, codeOverrides);
  const codeAfter = codeFor(active, sel.after, codeOverrides);
  const sameBranch = sel.before === sel.after;
  const identicalCode = codeBefore === codeAfter;
  const visibleInputs = inputsFor(active, sel.before, sel.after);
  const previewRun = active.run(vals, sel.before, sel.after);
  const checklist = vibeChecklist({ before: codeBefore, after: codeAfter, run: previewRun, inputs: visibleInputs });
  const baseline = baselines[active.id];
  const baselineChanged = baseline ? baseline.code !== codeAfter : false;
  const flutter = flutterDiff(codeBefore, codeAfter);
  const dtos = dtoDiff(codeBefore, codeAfter);
  const detailGroups = useMemo(() => {
    const groups = active.id === 'case-core-modul'
      ? groupsFromFiles({
          'api.js': { after: coreApi },
          'core/pricing.js': { before: codeBefore, after: codeAfter },
          'modules/order.js': { after: coreOrder },
          'modules/promo.js': { after: corePromo },
          'modules/invoice.js': { after: coreInvoice },
        })
      : groupsFromFiles({ [active.file.split(' ')[0]]: { before: codeBefore, after: codeAfter } });
    const entry = previewRun.spans.find((sp) => sp.kind === 'endpoint');
    if (entry && groups.length === 1 && !groups[0].connected) {
      groups[0].title = entry.name.replace(/\s*\(.*\)$/, '');
      groups[0].connected = true;
      groups[0].entryPoints = [{ endpoint: groups[0].title, file: active.file, handler: '' }];
    }
    return groups;
  }, [active, codeBefore, codeAfter, previewRun]);
  const isFlutter = active.lang === 'Flutter' || /Widget|StatefulWidget|StatelessWidget/.test(codeAfter);
  const stale =
    result && result.caseId === active.id &&
    (JSON.stringify(result.input) !== JSON.stringify(vals) ||
      result.codeBefore !== codeBefore ||
      result.codeAfter !== codeAfter);

  const addFromFolder = async (fileList) => {
    const all = [...fileList];
    const skip = /(^|\/)(node_modules|\.git|vendor|dist|build|\.next|target)(\/|$)/;
    const codeFiles = all.filter((f) => !skip.test(f.webkitRelativePath || f.name) && /\.(js|jsx|ts|tsx|php|py|go|rs|java|cs|rb|dart|kt|swift|c|cpp|h|vue|ex|exs|lua|ml|res|scala|sol|zig|sh)$/i.test(f.name)).slice(0, 300);
    if (!codeFiles.length) return;
    const root = (all[0].webkitRelativePath || all[0].name).split('/')[0] || 'repository';
    let endpoints = [], functions = [], fields = [], effects = [], firstCode = '', firstFile = codeFiles[0].webkitRelativePath || codeFiles[0].name;
    for (const f of codeFiles) {
      const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
      const code = await f.text();
      if (!firstCode) { firstCode = code; firstFile = rel; }
      const r = analyzeMulti(code, rel);
      endpoints.push(...r.endpoints); functions.push(...r.functions);
      for (const fd of detectFields(code)) if (!fields.some((x) => x.name === fd.name)) fields.push(fd);
      for (const e of sideEffectsOf(code)) if (!effects.includes(e)) effects.push(e);
    }
    const ext = firstFile.split('.').pop().toLowerCase();
    const lang = { js:'JavaScript', jsx:'React', ts:'TypeScript', tsx:'React', php:'PHP', py:'Python', go:'Go', rs:'Rust', java:'Java', cs:'C#', rb:'Ruby', dart:'Dart', kt:'Kotlin', swift:'Swift', vue:'Vue' }[ext] || ext.toUpperCase();
    const scanned = makeScannedCase({ id: 'folder-' + Date.now(), repo: root, lang, file: firstFile, code: firstCode, fields, endpoints, functions, effects, fileCount: codeFiles.length });
    setScannedCases((prev) => [scanned, ...prev]);
    setTimeout(() => pick(scanned.id), 0);
  };

  const pick = (id) => {
    const c = allCases.find((x) => x.id === id) || scannedCases.find((x) => x.id === id); if (!c) return;
    setActiveId(id);
    setLastOpened(id);
    setRecentIds((prev) => { const next = [id, ...prev.filter((x) => x !== id)].slice(0, 3); localStorage.setItem('bav-recent', JSON.stringify(next)); return next; });
    setView('detail');
    setVals(defaultInputs(c));
    setResult(null);
    setOpenSpans(new Set());
    setDrawer(false);
  };

  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 768px)').matches) setCollapsed((v) => !v);
    else setDrawer((v) => !v);
  };

  const runWith = (beforeId, afterId, values = vals) => {
    setResult({
      caseId: active.id,
      input: { ...values },
      beforeId,
      afterId,
      codeBefore: codeFor(active, beforeId, codeOverrides),
      codeAfter: codeFor(active, afterId, codeOverrides),
      data: active.run(values, beforeId, afterId),
    });
    setOpenSpans(new Set());
  };

  const execute = () => {
    runWith(sel.before, sel.after);
    const entry = { repo: active.repo, verdict: previewRun.verdict, at: new Date().toLocaleString('id-ID') };
    setHistory((prev) => { const next = [entry, ...prev].slice(0, 20); localStorage.setItem('bav-history', JSON.stringify(next)); return next; });
  };
  const takeBaseline = () => setBaselines((prev) => { const next = { ...prev, [active.id]: { code: codeAfter, at: new Date().toLocaleString('id-ID') } }; localStorage.setItem('bav-baselines', JSON.stringify(next)); return next; });
  const copyText = async (text) => { try { await navigator.clipboard.writeText(text); } catch {} };
  const reportMarkdown = () => [
    '# Laporan Before/After Validator', '',
    `Repository: **${active.repo}** (${active.lang} — ${active.title})`,
    `Verdict: **${verdictLabel(previewRun.verdict)}**`,
    `Perbandingan: ${beforeBranch.label} → ${afterBranch.label}`, '',
    '## Alasan', ...previewRun.reasons.map((r) => `- ${r}`), '',
    '## Field baru', ...(fieldBaruList.length ? fieldBaruList.map((f) => `- +${f}`) : ['- tidak ada']), '',
    '## Transaksi DB', ...(dbTxList.length ? dbTxList.map((t) => `- ${t}`) : ['- tidak ada']), '',
    '## Trace', ...previewRun.spans.map((sp) => `- ${spanDisplayName(sp)}${spanStatus(sp) ? ` (${spanStatus(sp)})` : ''}`), '',
    `Total Beranda: ${allCases.length} repository · 103 trace berubah · 98 input baru`,
  ].join('\n');
  const downloadReport = () => {
    const url = URL.createObjectURL(new Blob([reportMarkdown()], { type: 'text/markdown' }));
    const a = document.createElement('a'); a.href = url; a.download = `laporan-${active.repo}.md`; a.click();
    URL.revokeObjectURL(url);
  };
  const scanDirectoryHandle = async (handle) => {
    const files = [];
    const walk = async (dir, prefix='') => {
      for await (const entry of dir.values()) {
        if (['node_modules','.git','vendor','dist','build','.next','target'].includes(entry.name)) continue;
        if (entry.kind === 'directory') await walk(entry, prefix + entry.name + '/');
        else { const f = await entry.getFile(); Object.defineProperty(f, 'webkitRelativePath', { value: handle.name + '/' + prefix + entry.name }); files.push(f); }
      }
    };
    await walk(handle);
    return files;
  };
  const watchFolder = async () => {
    if (!window.showDirectoryPicker) { folderInputRef.current?.click(); return; }
    const handle = await window.showDirectoryPicker();
    watchHandleRef.current = handle;
    setWatching(handle.name);
    addFromFolder(await scanDirectoryHandle(handle));
  };
  useEffect(() => {
    if (!watching) return;
    const t = setInterval(async () => {
      if (watchHandleRef.current) addFromFolder(await scanDirectoryHandle(watchHandleRef.current));
    }, 5000);
    return () => clearInterval(t);
  }, [watching]);

  // Ganti branch: input/verdict/worktree/trace ikut berubah. Bila sudah
  // pernah Execute, hasil langsung dihitung ulang untuk pasangan baru.
  const setBranch = (sideName, id) => {
    const next = { ...sel, [sideName]: id };
    setBranchSel((prev) => ({ ...prev, [active.id]: next }));
    if (result && result.caseId === active.id) runWith(next.before, next.after);
  };

  const swapBranches = () => {
    const next = { before: sel.after, after: sel.before };
    setBranchSel((prev) => ({ ...prev, [active.id]: next }));
    if (result && result.caseId === active.id) runWith(next.before, next.after);
  };

  const editCode = (branchId, code) =>
    setCodeOverrides((prev) => ({
      ...prev,
      [active.id]: { ...prev[active.id], [branchId]: code },
    }));

  const resetCode = (branchId) =>
    setCodeOverrides((prev) => {
      const forCase = { ...prev[active.id] };
      delete forCase[branchId];
      return { ...prev, [active.id]: forCase };
    });

  // Before/After bisa branch, working tree, atau id commit lama.
  const branchOptions = refsOf(active).map((b) => ({
    value: b.id,
    label: b.label,
    note: b.note,
    icon: GitBranch,
  }));
  const commitRefs = active.commits || [];
  const presetCommits = () => {
    if (commitRefs.length < 2) return;
    const next = { before: commitRefs[commitRefs.length - 1].id, after: commitRefs[0].id };
    setBranchSel((prev) => ({ ...prev, [active.id]: next }));
    if (result && result.caseId === active.id) runWith(next.before, next.after);
  };
  const presetHead = () => {
    const next = { before: 'master', after: 'working-tree' };
    setBranchSel((prev) => ({ ...prev, [active.id]: next }));
    if (result && result.caseId === active.id) runWith(next.before, next.after);
  };
  const diffCommand = sel.after === 'working-tree'
    ? `git diff ${sel.before === 'master' ? 'HEAD' : sel.before}`
    : `git diff ${sel.before}..${sel.after}`;

  const setVal = (f, raw) =>
    setVals((v) => ({
      ...v,
      [f.name]: f.type === 'number' ? Number(raw) : f.type === 'boolean' ? raw === 'true' : raw,
    }));

  const fieldBaruList = [
    ...visibleInputs.filter((f) => f.since).map((f) => f.name),
    ...(active.id === 'case-core-modul' && visibleInputs.some((f) => f.name === 'kodePromo' && f.since) ? ['input.kodePromo'] : []),
    ...dtos.flatMap((d) => d.added.map((f) => `${d.name}.${f.name}`)),
  ];
  const dbTxList = [...new Set(detailGroups.flatMap((g) => g.dbTransactions))];
  const alasanList = [...new Set([
    ...previewRun.reasons,
    ...fieldBaruList.map((f) => `Field baru +${f} harus diteruskan pemanggil lama.`),
    ...dbTxList.map((t) => `Transaksi DB baru: ${t}.`),
    ...detailGroups.flatMap((g) => g.integrations.map((i) => `Integrasi baru: ${i}.`)),
    ...detailGroups.flatMap((g) => g.impactedFunctions.map((f) => `Terdampak: ${f.file}::${f.name}() (${f.relation || 'berantai'}).`)),
    ...checklist.filter((i) => !i.ok).map((i) => `Checklist: ${i.label}`),
    `Verdict ${verdictLabel(previewRun.verdict)} dari aturan deterministik, level tertinggi menang.`,
  ])];
  const homeGroups = [
    ['semua', 'Semua', allCases.length],
    ['bahasa', 'Bahasa', allCases.filter((c) => groupOf(c) === 'bahasa').length],
    ['framework', 'Framework & stack', allCases.filter((c) => groupOf(c) === 'framework').length],
    ['lintas', 'Lintas modul', allCases.filter((c) => groupOf(c) === 'lintas').length],
    ...(scannedCases.length ? [['saya', 'Repository saya', scannedCases.length]] : []),
  ];

  return (
    <div className="flex min-h-screen bg-zinc-50 text-zinc-900">
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 border-r border-zinc-200 transition-[width] md:block ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <Sidebar collapsed={collapsed} view={view} onHome={() => { setView('home'); setDrawer(false); }} recent={recent} favorites={favorites} onPick={pick} verdictCounts={verdictCounts} totalCards={allCases.length} onAddFolder={() => folderInputRef.current?.click()} />
      </aside>

      {drawer && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button aria-label="Tutup menu" className="absolute inset-0 bg-zinc-900/40" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-zinc-200 bg-white shadow-xl">
            <button
              aria-label="Tutup menu"
              onClick={() => setDrawer(false)}
              className="absolute right-2 top-3 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
            <Sidebar collapsed={false} view={view} onHome={() => { setView('home'); setDrawer(false); }} recent={recent} favorites={favorites} onPick={pick} verdictCounts={verdictCounts} totalCards={allCases.length} onAddFolder={() => folderInputRef.current?.click()} />
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-zinc-200 bg-white px-4 sm:px-6">
          <button
            onClick={toggleSidebar}
            aria-label="Buka/tutup sidebar"
            className="rounded-md border border-zinc-200 bg-white p-2 text-zinc-900 hover:bg-zinc-100"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          {view === 'home' ? (
            <h1 className="truncate text-sm font-semibold sm:text-base">Beranda — pilih repository / modul</h1>
          ) : (
            <div className="flex min-w-0 items-center gap-1.5 text-sm">
              <button onClick={() => setView('home')} className="shrink-0 font-medium text-zinc-500 hover:text-zinc-900">Beranda</button>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" aria-hidden />
              <h1 className="truncate font-semibold">{active.repo}</h1>
              <TechIcons caseId={active.id} size={16} />
            </div>
          )}
          <span className="ml-auto hidden shrink-0 text-right leading-tight lg:block">
            <span className="block text-sm font-bold">before/after</span>
            <span className="block text-[11px] text-zinc-500">trace diff</span>
          </span>
          <Button variant="outline" size="sm" onClick={() => copyText(reportMarkdown())} className="shrink-0">
            <Copy className="mr-1.5 h-4 w-4" aria-hidden /> Salin laporan
          </Button>
          <Button variant="outline" size="sm" onClick={downloadReport} className="shrink-0" title="Unduh laporan .md">
            <Download className="mr-1.5 h-4 w-4" aria-hidden /> .md
          </Button>
        </header>

        <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
          {view === 'home' ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-xl font-bold">Repository / modul</h2>
                  <p className="mt-1 max-w-2xl text-sm text-zinc-500">
                    {allCases.length} repository contoh · 103 trace berubah · 98 input baru.
                    Klik card untuk membuka trace diff-nya: pilih branch before/after
                    (repo case awal juga bisa antar id commit lama), isi input yang
                    dibutuhkan, lalu Execute. Klik Pin di card untuk menaruhnya di Favorit.
                  </p>
                </div>
                <Button onClick={() => folderInputRef.current?.click()} className="shrink-0 bg-zinc-900 text-white hover:bg-zinc-800">
                  <FolderPlus className="mr-1.5 h-4 w-4" aria-hidden /> Tambah repository dari folder
                </Button>
              </div>
              <GroupPanel groups={MULTI_FLOW_GROUPS} title="Grup perubahan terhubung — contoh 1 repo banyak flow" note="Perubahan dipilih per flow yang saling terhubung, bukan per file. Klik grup untuk detail dan checkbox file/function; yang tidak terhubung masuk Lainnya. Dihitung engine dari file asli cases/case-multi-flow." />
              <div className="rounded-lg border border-dashed border-zinc-300 bg-white px-4 py-3 text-sm text-zinc-600">
                <strong className="text-zinc-900">Catatan folder:</strong> tambah repository
                dari folder proyek — file kode dibaca, field + flow + side-effect dideteksi,
                lalu langsung dibuka sebagai detail. Scan browser adalah snapshot;
                riwayat git penuh lewat Tauri/CLI.
                <span className="mt-2 flex flex-wrap items-center gap-2">
                  <Button variant={focusMode ? 'default' : 'outline'} size="sm" onClick={() => setFocusMode(v=>!v)}>Mode fokus: hanya PERLU REVIEW/BREAKING</Button>
                  <Button variant="outline" size="sm" onClick={watchFolder}>{watching ? `Watch folder aktif: ${watching}` : 'Watch folder otomatis'}</Button>
                  {history[0] && <span className="text-xs text-zinc-500">Riwayat terakhir: {history[0].repo} · {verdictLabel(history[0].verdict)} · {history[0].at}</span>}
                </span>
              </div>
              {(verdictCounts.BREAKING || 0) > 0 && (
                <p className="flex items-start gap-2 rounded-lg border border-zinc-900 bg-zinc-900 px-4 py-3 text-sm text-white">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span><strong>{verdictCounts.BREAKING} repository BREAKING</strong> — kontrak lama tidak kompatibel, cek sebelum merge. Ringkasan: AMAN {verdictCounts.AMAN || 0} · PERLU REVIEW {verdictCounts.REVIEW || 0} · BREAKING {verdictCounts.BREAKING || 0} dari {allCases.length} repository.</span>
                </p>
              )}
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" aria-hidden />
                <input value={repoSearch} onChange={(e) => setRepoSearch(e.target.value)} placeholder="Cari repository, bahasa, stack, atau kasus…" className="w-full rounded-md border border-zinc-300 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-zinc-900" />
              </label>
              <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter repository">
                {homeGroups.map(([key, label, count]) => (
                  <Button key={key} variant={homeFilter === key ? 'default' : 'outline'} size="sm" onClick={() => setHomeFilter(key)}>
                    {label} {count}
                  </Button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {allCases
                  .filter((c) => homeFilter === 'semua' || groupOf(c) === homeFilter)
                  .filter((c) => `${c.repo} ${c.lang} ${c.title} ${c.file} ${(TECH[c.id] || []).map(([, l]) => l).join(' ')}`.toLowerCase().includes(repoSearch.toLowerCase()))
                  .filter((c) => !focusMode || c.run(defaultInputs(c), 'master', 'working-tree').verdict !== 'AMAN')
                  .map((c) => {
                  const head = c.commits?.[0];
                  const preview = c.run(defaultInputs(c), 'master', 'working-tree');
                  const [fileCount, moduleCount] = fileModuleCounts(c);
                  const changed = preview.spans.filter((sp) => ['BERUBAH', 'BARU'].includes(spanStatus(sp))).length;
                  const impacted = preview.spans.filter((sp) => spanStatus(sp) === 'TERDAMPAK').length;
                  const operation = preview.spans.find((sp) => sp.kind === 'endpoint');
                  const pinned = favoriteIds.includes(c.id);
                  return (
                    <div key={c.id} className={`relative rounded-xl border bg-white p-4 shadow-sm transition hover:border-zinc-400 hover:shadow ${pinned ? 'border-zinc-400' : 'border-zinc-200'}`}>
                      <button onClick={() => pick(c.id)} className="block w-full text-left" aria-label={`Buka repository ${c.repo}`}>
                        <span className="flex items-start justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2"><TechIcons caseId={c.id} /><span className="truncate font-mono text-sm font-semibold">{c.repo}</span></span>
                          <Badge className={verdictClass(preview.verdict)}>{verdictLabel(preview.verdict)}</Badge>
                        </span>
                        <span className="mt-2 flex flex-wrap gap-1">
                          {(TECH[c.id] || [[null, c.lang]]).map(([, label]) => (
                            <span key={label} className="rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">{label}</span>
                          ))}
                        </span>
                        <span className="mt-2 block text-sm font-medium">{c.lang} — {c.title}</span>
                        <span title={c.file} className="mt-2 block truncate font-mono text-xs text-zinc-500">M {c.file.split(' ')[0]}</span>
                        <span className="mt-1 block text-xs text-zinc-600">{fileCount} file · {moduleCount} modul · HEAD {head ? `${head.id} · ${head.message}` : 'master'} → working tree</span>
                        <span className="mt-2 flex flex-wrap gap-1 text-[11px]">
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">{changed} berubah</span>
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">{impacted} terdampak</span>
                          <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-700">{inputsFor(c, 'master', 'working-tree').length} input</span>
                          {operation && <span className="max-w-full truncate rounded-full bg-zinc-100 px-2 py-0.5 font-mono font-medium text-zinc-700">{spanDisplayName(operation)}</span>}
                        </span>
                        {lastOpened === c.id && <span className="mt-2 block text-[11px] font-semibold uppercase tracking-wide text-zinc-900">Terakhir dibuka</span>}
                        <span className="mt-3 block pr-24 text-sm font-medium text-zinc-900">Buka repository →</span>
                      </button>
                      <button
                        onClick={() => toggleFavorite(c.id)}
                        aria-pressed={pinned}
                        className={`absolute bottom-4 right-4 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${pinned ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'}`}
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden /> {pinned ? 'Terpin' : 'Pin'}
                      </button>
                    </div>
                  );
                })}
                <button onClick={() => folderInputRef.current?.click()} className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white p-4 text-center transition hover:border-zinc-500">
                  <Plus className="h-6 w-6 text-zinc-400" aria-hidden />
                  <div className="mt-2 text-sm font-medium">Tambah repository dari folder</div>
                  <p className="mt-1 text-xs text-zinc-500">Pilih folder proyek: file kode dibaca, field + flow + side-effect dideteksi. Riwayat git penuh lewat Tauri/CLI.</p>
                </button>
              </div>
            </>
          ) : (
          <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <CardTitle className="text-sm">Field baru ({fieldBaruList.length})</CardTitle>
                <Badge className={verdictClass(previewRun.verdict)}>{verdictLabel(previewRun.verdict)}</Badge>
              </CardHeader>
              <CardContent>
                <p className="font-mono text-xs leading-6 text-zinc-700">{fieldBaruList.map((f) => '+' + f).join(', ') || 'tidak ada field baru'}</p>
                {dtos.length > 0 && <p className="mt-1 text-xs text-zinc-500">DTO kecek: {dtos.map(d=>`${d.name} (${d.fields.map(f=>f.name).join(', ')})`).join(' · ')}</p>}
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm">Transaksi DB ({dbTxList.length})</CardTitle></CardHeader>
              <CardContent>
                <p className="font-mono text-xs leading-6 text-zinc-700">{dbTxList.join(' · ') || 'tidak ada transaksi DB baru'}</p>
              </CardContent>
            </Card>
          </div>
          {previewRun.verdict === 'BREAKING' && (
            <p className="flex items-start gap-2 rounded-lg border border-zinc-900 bg-zinc-900 px-4 py-3 text-sm text-white">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span><strong>BREAKING</strong> — kontrak lama tidak kompatibel untuk {active.repo}, cek alasan di bawah sebelum merge.</span>
            </p>
          )}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-sm">{active.repo} — {active.title}</CardTitle>
              <Badge className={verdictClass(previewRun.verdict)}>{verdictLabel(previewRun.verdict)}</Badge>
            </CardHeader>
            <CardContent>
              <details>
                <summary className="cursor-pointer text-sm font-medium">Alasan ({alasanList.length})</summary>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
                  {alasanList.map((r) => <li key={r} className="[overflow-wrap:anywhere]">{r}</li>)}
                </ul>
              </details>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-sm">
                <GitBranch className="h-4 w-4" aria-hidden />
                Branch / id commit yang dibandingkan
              </CardTitle>
              <span title={active.file} className="min-w-0 truncate font-mono text-xs text-zinc-500">{active.file}</span>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                {[
                  ['before', 'Before', 'bg-amber-500', beforeBranch],
                  ['after', 'After', 'bg-emerald-600', afterBranch],
                ].map(([sideName, label, dot, br], i) => (
                  <Fragment key={sideName}>
                    {i === 1 && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={swapBranches}
                        className="mx-auto mt-6 shrink-0"
                        aria-label="Tukar branch before dan after"
                      >
                        <ArrowLeftRight className="mr-1.5 h-4 w-4" aria-hidden />
                        Tukar
                      </Button>
                    )}
                    <div key={sideName} className="min-w-0">
                      <div className="mb-1 flex items-center gap-2 text-sm">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden />
                        <span className="font-medium">{label}</span>
                      </div>
                      <Combobox
                        options={branchOptions}
                        value={sel[sideName]}
                        onChange={(id) => setBranch(sideName, id)}
                        placeholder="Pilih branch / id commit…"
                        searchPlaceholder="Cari branch atau id commit…"
                        emptyText="Branch/commit tidak ditemukan."
                        groupLabel="Commit lama & branch"
                        mono
                        ariaLabel={`Pilih ${label.toLowerCase()}`}
                      />
                      <p className="mt-1.5 text-xs text-zinc-500">{br.note}</p>
                    </div>
                  </Fragment>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={presetCommits} disabled={commitRefs.length < 2}>
                  Antar commit lama
                </Button>
                <Button variant="outline" size="sm" onClick={presetHead}>
                  HEAD → belum commit
                </Button>
                <code className="font-mono text-xs text-zinc-500">{diffCommand}</code>
              </div>
              {(sameBranch || identicalCode) && (
                <p className="flex items-start gap-2 break-words rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 [overflow-wrap:anywhere]">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  {sameBranch
                    ? 'Before dan after sama — tidak ada diff, worktree bersih.'
                    : `Isi ${active.file} di ${beforeBranch.label} dan ${afterBranch.label} sama persis — tidak ada diff.`}
                </p>
              )}
              <details>
                <summary className="cursor-pointer text-sm font-medium text-zinc-700 hover:text-zinc-900">
                  Tempel kode
                </summary>
                <div className="mt-2 grid gap-3 lg:grid-cols-2">
                  {[
                    ['before', beforeBranch, codeBefore],
                    ['after', afterBranch, codeAfter],
                  ].map(([sideName, br, code]) => (
                    <div key={sideName} className="min-w-0">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs text-zinc-500">
                          {sideName === 'before' ? 'Before' : 'After'} · {br.label}
                        </span>
                        {codeOverrides[active.id]?.[br.id] !== undefined && (
                          <button
                            onClick={() => resetCode(br.id)}
                            className="shrink-0 text-xs font-medium text-zinc-700 underline hover:text-zinc-900"
                          >
                            Kembalikan kode branch
                          </button>
                        )}
                      </div>
                      <textarea
                        value={code}
                        onChange={(e) => editCode(br.id, e.target.value)}
                        spellCheck={false}
                        rows={8}
                        aria-label={`Kode ${sideName} branch ${br.label}`}
                        className="w-full rounded-md border border-zinc-300 bg-white p-2.5 font-mono text-xs leading-5 outline-none focus:border-zinc-900"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-zinc-500">
                  Editan tersimpan ke branch yang sedang dipilih di sisi itu — pindah
                  branch lalu kembali tidak menghilangkannya. Trace &amp; verdict
                  mengikuti tahap branch; diff kode hasil editan tampil di worktree.
                </p>
              </details>
            </CardContent>
          </Card>
          <GroupPanel groups={detailGroups} title="Grup perubahan terhubung" note="Dari before/after yang dipilih. Snapshot contoh satu file; grup lintas file penuh dihitung CLI/Tauri dari seluruh repo." />
          <Card>
            <CardContent className="pt-6">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm font-semibold">
                  Penjaga vibe code
                  <Badge className={verdictClass(previewRun.verdict)}>{verdictLabel(previewRun.verdict)}</Badge>
                  <span className="text-xs font-normal text-zinc-500">
                    {checklist.filter((i) => !i.ok).length} checklist bermasalah · 10 tahap, klik untuk membuka
                  </span>
                </summary>
                <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Tahap penjaga vibe code">
                  {[[1,'Watch'],[2,'Checklist'],[3,'Prompt AI'],[4,'Baseline'],[5,'Blast radius'],[6,'Test + curl'],[7,'Berbahaya'],[8,'Laporan commit'],[9,'Riwayat'],[10,'Mode fokus']].map(([n, label]) => (
                    <Button key={n} variant={vibeTab === n ? 'default' : 'outline'} size="sm" onClick={() => setVibeTab(n)}>
                      {n} {label}
                    </Button>
                  ))}
                </div>
                <div className="mt-3 space-y-3 text-sm">
                  {vibeTab === 1 && (
                    <div>
                      <p className="text-zinc-600">Pantau folder otomatis, perubahan langsung discan ulang.</p>
                      <Button variant="outline" size="sm" className="mt-2" onClick={watchFolder}>{watching ? `Watch folder aktif: ${watching}` : 'Watch folder otomatis'}</Button>
                    </div>
                  )}
                  {vibeTab === 2 && (
                    <ul className="space-y-1.5">
                      {checklist.map((i) => <li key={i.label} className="flex gap-2"><span>{i.ok ? '✅' : '⚠️'}</span><span>{i.label}</span></li>)}
                    </ul>
                  )}
                  {vibeTab === 3 && (
                    <div>
                      <p className="text-zinc-600">Prompt siap tempel untuk AI memperbaiki temuan checklist.</p>
                      <Button variant="outline" size="sm" className="mt-2" onClick={() => copyText(fixPrompt({ repo: active.repo, file: active.file, run: previewRun, checklist }))}>Copy prompt perbaikan untuk AI</Button>
                    </div>
                  )}
                  {vibeTab === 4 && (
                    <div>
                      <Button variant="outline" size="sm" onClick={takeBaseline}>Ambil snapshot baseline</Button>
                      {baseline && <p className="mt-2 text-xs text-zinc-500">Baseline {baseline.at}: {baselineChanged ? 'kode berubah sejak snapshot' : 'kode sama dengan snapshot'}.</p>}
                    </div>
                  )}
                  {vibeTab === 5 && (
                    <p className="font-mono text-xs leading-6 text-zinc-600">{previewRun.spans.map((sp) => spanDisplayName(sp)).join(' → ')}</p>
                  )}
                  {vibeTab === 6 && (
                    <div className="space-y-3">
                      <p className="font-mono text-xs text-zinc-600">{edgeCases(visibleInputs).join(' · ')}</p>
                      <pre className="overflow-x-auto rounded-md bg-zinc-50 p-2 font-mono text-xs">{curlExample(previewRun.spans[0]?.name, visibleInputs)}</pre>
                      {isFlutter && (
                        <div>
                          <div className="font-medium">Flutter mendalam</div>
                          <ul className="mt-1 space-y-1 text-xs text-zinc-600">
                            {Object.entries(flutter).filter(([,v])=>v.after.length).map(([k,v])=>(
                              <li key={k}><span className="font-mono">{k}</span>: {v.after.join(', ')}{v.added.length ? ` · baru: ${v.added.join(', ')}` : ''}{v.removed.length ? ` · hilang: ${v.removed.join(', ')}` : ''}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                  {vibeTab === 7 && (
                    <ul className="space-y-1.5">
                      {checklist.filter((i) => !i.ok).length === 0 && <li>Tidak ada perubahan berbahaya terdeteksi.</li>}
                      {checklist.filter((i) => !i.ok).map((i) => <li key={i.label} className="flex gap-2"><span>⚠️</span><span>{i.label}</span></li>)}
                      {dbTxList.map((t) => <li key={t} className="font-mono text-xs">Transaksi DB baru: {t}</li>)}
                    </ul>
                  )}
                  {vibeTab === 8 && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => copyText(commitReport({ repo: active.repo, file: active.file, run: previewRun, checklist }))}>Copy laporan commit</Button>
                      <Button variant="outline" size="sm" onClick={() => copyText(reportMarkdown())}>Salin laporan</Button>
                      <Button variant="outline" size="sm" onClick={downloadReport}>Unduh .md</Button>
                    </div>
                  )}
                  {vibeTab === 9 && (
                    <p className="text-xs text-zinc-600">{history.length ? history.slice(0, 10).map((h) => `${h.repo} · ${verdictLabel(h.verdict)} · ${h.at}`).join(' · ') : 'Belum ada riwayat validasi. Tekan Execute untuk mencatat.'}</p>
                  )}
                  {vibeTab === 10 && (
                    <div>
                      <p className="text-zinc-600">Mode fokus hanya menampilkan repository PERLU REVIEW / BREAKING di Beranda.</p>
                      <Button variant={focusMode ? 'default' : 'outline'} size="sm" className="mt-2" onClick={() => setFocusMode((v) => !v)}>
                        Mode fokus: {focusMode ? 'aktif' : 'nonaktif'}
                      </Button>
                    </div>
                  )}
                </div>
              </details>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <CardTitle className="text-sm">Input yang dibutuhkan</CardTitle>
              <Button onClick={execute} className="shrink-0 bg-zinc-900 text-white hover:bg-zinc-800">
                <Play className="mr-1.5 h-4 w-4" aria-hidden />
                Execute
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visibleInputs.map((f) => (
                  <label key={f.name} className="block text-sm">
                    <span className="mb-1 flex items-baseline gap-2">
                      <span className="font-mono text-[13px] font-medium">{f.name}</span>
                      {(f.hint ||
                        (f.since &&
                          STAGE_ORDER[stageOf(active, sel.before)] < STAGE_ORDER[f.since] &&
                          'baru di AFTER') ||
                        (f.since &&
                          STAGE_ORDER[stageOf(active, sel.after)] < STAGE_ORDER[f.since] &&
                          'hanya di BEFORE')) && (
                        <span className="text-xs text-zinc-400">
                          {f.hint ||
                            (STAGE_ORDER[stageOf(active, sel.before)] < STAGE_ORDER[f.since]
                              ? 'baru di AFTER'
                              : 'hanya di BEFORE')}
                        </span>
                      )}
                    </span>
                    {f.type === 'boolean' || f.type === 'enum' ? (
                      <Combobox
                        options={(f.type === 'boolean'
                          ? ['true', 'false']
                          : f.options || []
                        ).map((o) => ({ value: String(o), label: String(o) }))}
                        value={String(vals[f.name])}
                        onChange={(v) => setVal(f, v)}
                        placeholder="Pilih nilai…"
                        searchPlaceholder="Cari nilai…"
                        emptyText="Nilai tidak ditemukan."
                        ariaLabel={`Pilih nilai ${f.name}`}
                      />
                    ) : (
                      <input
                        type={f.type === 'number' ? 'number' : 'text'}
                        className="w-full rounded-md border border-zinc-300 bg-white px-2.5 py-2 text-sm outline-none focus:border-zinc-900"
                        value={vals[f.name]}
                        onChange={(e) => setVal(f, e.target.value)}
                      />
                    )}
                  </label>
                ))}
              </div>
              {!result && (
                <p className="mt-3 text-xs text-zinc-500">
                  Worktree &amp; trace adalah output — muncul setelah Execute. Branch
                  before ({beforeBranch.label}) dan after ({afterBranch.label})
                  dijalankan deterministik tanpa AI.
                </p>
              )}
              {stale && (
                <p className="mt-3 text-xs font-medium text-zinc-700">
                  Input berubah sejak Execute terakhir — tekan Execute lagi untuk hasil baru.
                </p>
              )}
            </CardContent>
          </Card>

          {result && result.caseId === active.id && (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <GitBranch className="h-4 w-4" aria-hidden />
                    Worktree — {active.repo}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-left text-sm">
                      <tbody className="font-mono text-[13px]">
                        <tr className="border-b border-zinc-100">
                          <td className="py-1.5 pr-3 text-zinc-500">{identicalCode ? '—' : 'M'}</td>
                          <td title={active.file} className="max-w-[320px] truncate py-1.5">{active.file}</td>
                          <td className="py-1.5 text-zinc-500">
                            {identicalCode
                              ? 'worktree bersih — tidak ada diff'
                              : `${beforeBranch.label} → ${afterBranch.label}`}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-zinc-700 hover:text-zinc-900">
                      Kode BEFORE | AFTER
                    </summary>
                    <div className="mt-2 overflow-x-auto rounded-md border border-zinc-200">
                      <div className="grid min-w-[720px] grid-cols-2 divide-x divide-zinc-200">
                        {[
                          [`Before · ${beforeBranch.label}`, codeBefore],
                          [`After · ${afterBranch.label}`, codeAfter],
                        ].map(([label, code]) => (
                          <div key={label} className="min-w-0">
                            <div className="border-b border-zinc-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                              {label}
                            </div>
                            <pre className="overflow-x-auto p-3 font-mono text-xs leading-5 text-zinc-800">{code}</pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  </details>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-3">
                  <CardTitle className="text-sm">Trace — span waterfall</CardTitle>
                  <Badge className={verdictClass(result.data.verdict)}>{verdictLabel(result.data.verdict)}</Badge>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                  <div className="min-w-[860px]">
                  <div className="grid grid-cols-[minmax(430px,1.15fr)_minmax(360px,1fr)] gap-3 border-b border-zinc-200 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <span>Span</span>
                    <span className="relative block font-mono normal-case tracking-normal">
                      <span>mulai</span>
                      <span className="absolute" style={{ left: '25%' }}>25%</span>
                      <span className="absolute" style={{ left: '50%' }}>50%</span>
                      <span className="absolute" style={{ left: '75%' }}>75%</span>
                      <span className="absolute right-0">selesai</span>
                    </span>
                  </div>
                  {result.data.spans.map((s, i) => (
                    <SpanRow
                      key={`${s.name}-${i}`}
                      s={s}
                      open={openSpans.has(i)}
                      onToggle={() =>
                        setOpenSpans((prev) => {
                          const next = new Set(prev);
                          if (next.has(i)) next.delete(i); else next.add(i);
                          return next;
                        })
                      }
                    />
                  ))}
                  </div>
                  </div>
                  <p className="px-3 py-2 text-xs text-zinc-500">
                    {result.data.spans.length} span · bar = cakupan dan urutan span, bukan durasi ·
                    pemanggil setara sejajar di depth yang sama · langsung = memanggil function
                    yang berubah, berantai = terdampak lewat pemanggil lain. Klik span untuk
                    attributes &amp; log BEFORE | AFTER.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between gap-3">
                  <CardTitle className="text-sm">
                    Response{result.data.response.status ? ` — HTTP ${result.data.response.status}` : ''}
                  </CardTitle>
                  <Badge className={verdictClass(result.data.verdict)}>{verdictLabel(result.data.verdict)}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <ul className="list-disc space-y-1 pl-5 text-sm text-zinc-700">
                    {result.data.reasons.map((r) => (
                      <li key={r} className="[overflow-wrap:anywhere]">{r}</li>
                    ))}
                  </ul>
                  <div className="overflow-x-auto rounded-md border border-zinc-200">
                    <div className="grid min-w-[560px] grid-cols-2 divide-x divide-zinc-200">
                      {[['Before', result.data.response.before], ['After', result.data.response.after]].map(
                        ([label, body]) => (
                          <div key={label} className="min-w-0">
                            <div className="border-b border-zinc-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                              {label}
                            </div>
                            <pre className="whitespace-pre-wrap break-all p-3 font-mono text-xs leading-5 text-zinc-800">
                              {JSON.stringify(body, null, 2)}
                            </pre>
                          </div>
                        ),
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader><CardTitle className="text-sm">Detail perubahan</CardTitle></CardHeader>
                <CardContent>
                  <details>
                    <summary className="cursor-pointer text-sm font-medium">Detail perubahan ({alasanList.length})</summary>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-700">
                      {alasanList.map((r) => <li key={r} className="[overflow-wrap:anywhere]">{r}</li>)}
                    </ul>
                    <p className="mt-3 font-mono text-xs leading-6 text-zinc-600">
                      Field baru: {fieldBaruList.map((f) => '+' + f).join(', ') || 'tidak ada'} ·
                      Transaksi DB: {dbTxList.join(' · ') || 'tidak ada'} ·
                      Span: {result.data.spans.map((sp) => `${spanDisplayName(sp)}${spanStatus(sp) ? ` ${spanStatus(sp)}` : ''}`).join(' → ')}
                    </p>
                  </details>
                </CardContent>
              </Card>
            </>
          )}
          </>
          )}
        </div>
        <input ref={folderInputRef} type="file" className="hidden" webkitdirectory="" directory="" multiple onChange={(e) => { addFromFolder(e.target.files); e.target.value = ''; }} />
      </main>
    </div>
  );
}
