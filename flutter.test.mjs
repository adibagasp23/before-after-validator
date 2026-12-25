import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFlutter, flutterDiff } from './src/flutter.js';
const code=`
class HargaPage extends StatefulWidget { const HargaPage({super.key}); }
class _HargaPageState extends State<HargaPage> { final c=TextEditingController(); void initState(){super.initState();} void dispose(){c.dispose();super.dispose();} Widget build(BuildContext context){ return FutureBuilder(future: null, builder: (_,s)=>Text('x')); } }
class HargaCubit extends Cubit<int> { HargaCubit():super(0); }
final hargaProvider = StateProvider<int>((ref)=>0);
final app=MaterialApp(routes:{'/harga':(_)=>HargaPage()}, home: BlocProvider<HargaCubit>(create:(_)=>HargaCubit(), child: ChangeNotifierProvider<HargaModel>(create:(_)=>HargaModel())));
final route=GoRoute(path:'/detail');
void nav(BuildContext c){ Navigator.pushNamed(c,'/harga'); }
Future<void> save() async { await FirebaseFirestore.instance.collection('log_harga').add({}); await FirebaseAuth.instance.signInWithEmailAndPassword(email:'a',password:'b'); await FirebaseStorage.instance.ref().putFile(file); const ch=MethodChannel('cipta/harga'); await ch.invokeMethod('hitungNative'); }
`;
test('flutter mendalam: widget/state/provider/bloc/route/firebase/channel',()=>{
  const a=analyzeFlutter(code);
  assert.ok(a.widgets.includes('HargaPage'));
  assert.ok(a.lifecycle.includes('initState')&&a.lifecycle.includes('dispose'));
  assert.ok(a.blocs.includes('HargaCubit'));
  assert.ok(a.riverpod.includes('hargaProvider'));
  assert.ok(a.routes.includes('/harga')&&a.routes.includes('/detail'));
  assert.ok(a.firebase.some(x=>x.includes('log_harga')));
  assert.ok(a.firebase.includes('Firebase Auth')&&a.firebase.includes('Firebase Storage'));
  assert.ok(a.platformChannels.includes('cipta/harga'));
  assert.ok(a.platformMethods.includes('hitungNative'));
  const d=flutterDiff('',code);
  assert.ok(d.widgets.added.includes('HargaPage'));
});
