#!/usr/bin/env node
// Multi-repository: scan banyak repo sekaligus, branch per repo.
//   node multi.mjs repo1 repo2 --branch main
import{execFileSync}from'node:child_process';
const args=process.argv.slice(2);let branch='HEAD';const repos=[];
for(let i=0;i<args.length;i++){if(args[i]==='--branch')branch=args[++i];else repos.push(args[i]);}
for(const r of repos){
  const git=(...a)=>{try{return execFileSync('git',['-C',r,...a],{encoding:'utf8'}).trim();}catch{return'';}};
  const cur=git('branch','--show-current');
  const changed=git('diff','--name-only',branch).split('\n').filter(Boolean);
  console.log(`${r} [${cur} vs ${branch}] ${changed.length} file different${changed.length?': '+changed.join(', '):''}`);
}
