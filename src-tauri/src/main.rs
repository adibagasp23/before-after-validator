#![cfg_attr(not(debug_assertions),windows_subsystem="windows")]
use std::process::Command;
fn git(repo:&str,args:&[&str])->Result<String,String>{
  let out=Command::new("git").arg("-C").arg(repo).args(args).output().map_err(|e|e.to_string())?;
  if out.status.success(){Ok(String::from_utf8_lossy(&out.stdout).into())}
  else{Err(String::from_utf8_lossy(&out.stderr).into())}}
#[tauri::command]
fn list_branches(repo:String)->Result<Vec<String>,String>{
  Ok(git(&repo,&["branch","--format=%(refname:short)"])?.lines().map(|s|s.to_string()).collect())}
#[tauri::command]
fn list_commits(repo:String,limit:Option<u32>)->Result<Vec<serde_json::Value>,String>{
  let n=format!("-{}",limit.unwrap_or(50).min(200));
  Ok(git(&repo,&["log","--all",&n,"--date=short","--format=%h%x09%ad%x09%s"])?.lines().filter_map(|l|{
    let mut p=l.splitn(3,'\t');
    Some(serde_json::json!({"id":p.next()?,"tanggal":p.next()?,"pesan":p.next()?}))
  }).collect())}
#[tauri::command]
fn changed_files(repo:String,from:String,to:String)->Result<Vec<String>,String>{
  let range=if to=="WORKTREE"{from.clone()}else{format!("{from}..{to}")};
  let mut v:Vec<String>=git(&repo,&["diff","--name-only",&range])?.lines().map(|s|s.to_string()).collect();
  if to=="WORKTREE"{v.extend(git(&repo,&["ls-files","--others","--exclude-standard"])?.lines().map(|s|s.to_string()));}
  Ok(v)}
#[tauri::command]
fn file_at(repo:String,rev:String,path:String)->String{
  if rev=="WORKTREE"{std::fs::read_to_string(format!("{repo}/{path}")).unwrap_or_default()}
  else{git(&repo,&["show",&format!("{rev}:{path}")]).unwrap_or_default()}}
#[tauri::command]
fn scan_repos(folders:Vec<String>)->Vec<serde_json::Value>{
  folders.iter().map(|f|{
    let branch=git(f,&["branch","--show-current"]).unwrap_or_default().trim().to_string();
    let dirty=git(f,&["status","--porcelain"]).map(|s|s.lines().count()).unwrap_or(0);
    serde_json::json!({"repo":f,"branch":branch,"fileBerubah":dirty})}).collect()}
fn main(){tauri::Builder::default()
  .invoke_handler(tauri::generate_handler![list_branches,list_commits,changed_files,file_at,scan_repos])
  .run(tauri::generate_context!()).expect("tauri");}
