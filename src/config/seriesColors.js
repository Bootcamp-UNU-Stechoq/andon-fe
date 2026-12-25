// Warna seri grafik OEE. Satu metrik satu warna di semua halaman, dan sengaja
// bukan warna keadaan (hijau/kuning/merah status) agar Quality tidak terbaca
// sebagai "error". Lolos uji buta warna dan kontras pada mode terang dan gelap
// untuk urutan ini; uji ulang bila diganti.
export const METRIC_COLORS = {
  oee: '#199e70',
  availability: '#2f7fe0',
  performance: '#c98500',
  quality: '#b83e7e'
}
