export function formatRupiah(nilai) {
  return 'Rp' + Math.round(nilai).toLocaleString('id-ID');
}
