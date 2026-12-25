/*
 * Setelah deploy, nama berkas hasil build berubah. Tab lama yang membuka
 * halaman baru gagal mengunduh berkas lama ("Failed to fetch dynamically
 * imported module"). Obatnya memuat ulang aplikasi SEKALI di alamat tujuan.
 * Waktu muat ulang terakhir dicatat agar tidak berputar terus saat server
 * memang mati.
 */
const KEY = 'andon.reloadedAt'
const MIN_INTERVAL_MS = 30_000

const CHUNK_ERROR = /dynamically imported module|importing a module script failed|unable to preload css/i

export function isChunkError(error) {
  return CHUNK_ERROR.test(error?.message ?? '')
}

/** true bila muat ulang terakhir sudah cukup lama (atau belum pernah). */
export function mayReload(storage, now = Date.now()) {
  const last = Number(storage.getItem(KEY) ?? 0)
  if (now - last < MIN_INTERVAL_MS) return false
  storage.setItem(KEY, String(now))
  return true
}

export function installChunkRecovery(router) {
  router.onError((error, to) => {
    if (isChunkError(error) && mayReload(sessionStorage)) window.location.assign(to.fullPath)
  })
}
