import { useAuthStore } from '../stores/auth'

/**
 * Memasang pemeriksaan hak akses sebelum setiap perpindahan halaman.
 *
 * Aturan dibaca dari meta halaman, yang diisi lewat definePage():
 *   definePage({ meta: { public: true } })                     halaman tanpa login
 *   definePage({ meta: { permission: 'masterdata:read' } })    butuh satu izin
 * Halaman tanpa meta tersebut wajib login dan boleh dibuka semua pengguna.
 *
 * Sesi sudah dipulihkan (auth.restore) di main.ts sebelum router dipasang,
 * jadi guard tidak perlu menunggu apa pun.
 */
export function installGuards(router) {
  router.beforeEach((to) => {
    const auth = useAuthStore()

    if (to.meta.public) {
      // Pengguna yang sudah login tidak perlu melihat halaman login lagi:
      // Operator ke /operator, Display ke /andon, lainnya ke beranda
      if (to.path === '/login' && auth.isAuthenticated) return auth.homePath
      return true
    }

    if (!auth.isAuthenticated) {
      // Simpan tujuan awal agar setelah login pengguna kembali ke sana.
      // Beranda tidak disimpan supaya tiap peran diarahkan ke halaman awalnya.
      return to.fullPath === '/' ? '/login' : { path: '/login', query: { redirect: to.fullPath } }
    }

    // Beranda Operator dan Display adalah halaman khususnya, bukan ringkasan pabrik
    if (to.path === '/' && auth.homePath !== '/') return auth.homePath

    if (to.meta.permission && !auth.can(to.meta.permission)) {
      return '/forbidden'
    }

    return true
  })
}
