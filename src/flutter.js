// Analisis Flutter mendalam: deterministik, pola statis.
const uniq=a=>[...new Set(a)];
const grab=(code,re,map=m=>m[1])=>uniq([...code.matchAll(re)].map(map).filter(Boolean));
export function analyzeFlutter(code=''){
  return {
    widgets: grab(code,/class\s+(\w+)\s+extends\s+(?:StatelessWidget|StatefulWidget|ConsumerWidget|HookWidget)/g),
    states: grab(code,/class\s+(\w+)\s+extends\s+State<[^>]+>/g),
    lifecycle: grab(code,/\b(initState|didChangeDependencies|didUpdateWidget|dispose|build|setState)\s*\(/g),
    providers: grab(code,/(?:ChangeNotifierProvider|Provider|BlocProvider|RepositoryProvider)(?:<([\w<>]+)>)?/g,m=>m[1]||'Provider'),
    riverpod: grab(code,/final\s+(\w+Provider)\s*=/g),
    blocs: grab(code,/class\s+(\w+(?:Bloc|Cubit))\b/g),
    routes: uniq([
      ...grab(code,/['"](\/[\w\-\/]*)['"]\s*:/g),
      ...grab(code,/GoRoute\(\s*path:\s*['"]([^'"]+)['"]/g),
      ...grab(code,/Navigator\.(?:pushNamed|pushReplacementNamed)\([^,]+,\s*['"]([^'"]+)['"]/g),
    ]),
    firebase: uniq([
      ...grab(code,/collection\(['"]([^'"]+)['"]\)/g).map(x=>'Firestore collection '+x),
      ...(/FirebaseAuth\.instance/.test(code)?['Firebase Auth']:[]),
      ...(/FirebaseStorage\.instance/.test(code)?['Firebase Storage']:[]),
      ...(/FirebaseMessaging\.instance/.test(code)?['Firebase Messaging']:[]),
      ...grab(code,/\.(signInWithEmailAndPassword|createUserWithEmailAndPassword|signOut|putFile|putData|getDownloadURL)\s*\(/g),
    ]),
    platformChannels: grab(code,/MethodChannel\(['"]([^'"]+)['"]\)/g),
    platformMethods: grab(code,/invokeMethod(?:<[^>]+>)?\(['"]([^'"]+)['"]/g),
    controllers: grab(code,/(\w+Controller)\s*\(/g),
    asyncUi: grab(code,/\b(FutureBuilder|StreamBuilder|ValueListenableBuilder|AnimatedBuilder)\b/g),
  };
}
export function flutterDiff(before='',after=''){
  const b=analyzeFlutter(before), a=analyzeFlutter(after), out={};
  for(const k of Object.keys(a)) out[k]={added:a[k].filter(x=>!b[k].includes(x)),removed:b[k].filter(x=>!a[k].includes(x)),after:a[k]};
  return out;
}
