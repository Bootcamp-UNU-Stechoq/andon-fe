/**
 * Halaman awal menurut izin, bukan nama peran. Dipakai setelah login dan saat
 * alamat '/' dibuka.
 *   ringkasan pabrik (analytics:read)  → '/'
 *   menjalankan produksi               → '/operator'
 *   hanya melihat Andon                → '/andon'
 * @param {(permission: string) => boolean} can
 */
export function homePathFor(can) {
  if (can('analytics:read')) return '/'
  if (can('production:operate')) return '/operator'
  if (can('andon:read')) return '/andon'
  return '/'
}
