// Parser tree-sitter (WASM) — akurat semua bahasa, pengganti regex.
// Ekstrak function/method: nama, params, calls, return, baris.
import Parser from 'web-tree-sitter';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const LANG={js:'javascript',mjs:'javascript',jsx:'javascript',ts:'typescript',tsx:'tsx',
  php:'php',py:'python',go:'go',rs:'rust',java:'java',cs:'c_sharp',rb:'ruby',
  dart:'dart',c:'c',cpp:'cpp',kt:'kotlin',swift:'swift',lua:'lua',sh:'bash'};
const FN_TYPES=new Set(['function_declaration','function_definition','method_declaration',
  'method_definition','function','arrow_function','constructor_declaration']);
let inited=false;const cache={};
export async function parseFunctions(code,ext){
  const lang=LANG[ext.replace('.','')];if(!lang)return null;
  if(!inited){await Parser.init();inited=true;}
  if(!cache[lang]){
    try{cache[lang]=await Parser.Language.load(
      path.join(root,'../node_modules/tree-sitter-wasms/out',`tree-sitter-${lang}.wasm`));}
    catch{return null;}}
  const parser=new Parser();parser.setLanguage(cache[lang]);
  const tree=parser.parse(code);const out=[];
  const walk=(node)=>{
    if(FN_TYPES.has(node.type)){
      const nameNode=node.childForFieldName?.('name');
      const paramsNode=node.childForFieldName?.('parameters');
      const body=node.childForFieldName?.('body');
      if(nameNode){
        const bodyText=body?body.text:'';
        out.push({name:nameNode.text,params:paramsNode?paramsNode.text.replace(/^\(|\)$/g,''):'',
          lang,calls:[...new Set([...bodyText.matchAll(/(?<!\.)\b(\w+)\s*\(/g)].map(m=>m[1]))],
          returns:[...bodyText.matchAll(/return\s+([^;\n]+)/g)].map(m=>m[1].trim().slice(0,80)),
          throws:/throw|raise|panic!/.test(bodyText),
          startLine:node.startPosition.row+1,endLine:node.endPosition.row+1});}}
    for(let i=0;i<node.childCount;i++)walk(node.child(i));};
  walk(tree.rootNode);return out;
}
