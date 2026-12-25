// Helper yang tidak berubah: dipakai hitungDiskon, berantai sampai
// function terakhir rapikanDiskon (daun, tidak memanggil apa-apa lagi).
export function bulatkanDiskon(nilai) {
  return rapikanDiskon(nilai);
}

export function rapikanDiskon(nilai) {
  return Math.max(0, Math.round(nilai));
}
