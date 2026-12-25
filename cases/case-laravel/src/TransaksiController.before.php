<?php
class PembayaranController {
  public function bayar($request){
    Pembayaran::create(['total'=>$request->total,'metode'=>$request->metode]);
    return response()->json(['status'=>'lunas']);
  }
}
