int ongkir(int berat, int jarak, bool express) {
  print('INSERT log_ongkir $berat $jarak express=$express');
  return berat * 1000 + jarak * 500 + (express ? 15000 : 0);
}
int totalKirim(int berat, int jarak, bool express) => ongkir(berat, jarak, express);
