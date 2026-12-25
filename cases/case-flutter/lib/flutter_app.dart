class HargaPage extends StatefulWidget { const HargaPage({super.key}); }
class _HargaPageState extends State<HargaPage> { final totalController = TextEditingController(); void initState(){super.initState();} void dispose(){totalController.dispose();super.dispose();} Widget build(BuildContext context){ return FutureBuilder(future: hitungHarga(100000,10,true), builder: (_,s)=>Text('${s.data}')); } }
class HargaCubit extends Cubit<int> { HargaCubit():super(0); }
final hargaProvider = StateProvider<int>((ref)=>0);
final app = MaterialApp(routes:{'/harga':(_)=>HargaPage()}, home: BlocProvider<HargaCubit>(create:(_)=>HargaCubit(), child: ChangeNotifierProvider<HargaModel>(create:(_)=>HargaModel())));
final route = GoRoute(path:'/detail-harga');
Future<void> simpan() async { await FirebaseAuth.instance.signInWithEmailAndPassword(email:'a@b.c',password:'rahasia'); await FirebaseStorage.instance.ref().putFile(file); const ch=MethodChannel('cipta/harga'); await ch.invokeMethod('hitungNative'); }
