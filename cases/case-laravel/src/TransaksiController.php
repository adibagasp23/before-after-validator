<?php
class PembayaranController {
  public function bayar($request){
    Pembayaran::create(['total'=>$request->total,'metode'=>$request->metode,'cicilan'=>$request->cicilan]);
    if($request->cicilan) JadwalCicilan::create(['bulan'=>$request->cicilan]);
    Mail::to($request->email)->send(new BuktiBayar());
    return response()->json(['status'=>'lunas','cicilan'=>$request->cicilan]);
  }
}
