// Status work order dan aksi yang sah, salinan tabel perpindahan status BE.
//
// BE tetap penjaga utamanya (409 INVALID_TRANSITION untuk perpindahan lain).
// Tabel ini hanya agar tombol yang pasti ditolak tidak pernah tampil.
//
// Kunci WO_STATUS sama persis dengan nilai `status` dari BE (huruf besar).
// Kunci WO_ACTIONS sekaligus bagian alamat endpoint: POST /work-orders/:id/approve.
//
// `icon` dan `barClass` (kelas Tailwind utuh) menemani warna di lencana, linimasa,
// dan bilah ringkasan, agar status tidak dibedakan dari warna saja.
//
// Tidak boleh mengimpor apa pun, supaya bisa dipakai tes tanpa Vue.

export const WO_STATUS = {
  DRAFT: { label: 'Draft', color: 'neutral', icon: 'i-lucide-pencil-line', barClass: 'bg-accented' },
  WAITING_APPROVAL: { label: 'Menunggu persetujuan', color: 'warning', icon: 'i-lucide-hourglass', barClass: 'bg-warning' },
  APPROVED: { label: 'Disetujui', color: 'info', icon: 'i-lucide-clipboard-check', barClass: 'bg-info' },
  REJECTED: { label: 'Ditolak', color: 'error', icon: 'i-lucide-circle-x', barClass: 'bg-error' },
  IN_PROGRESS: { label: 'Berjalan', color: 'success', icon: 'i-lucide-play', barClass: 'bg-success' },
  FINISHED: { label: 'Selesai', color: 'neutral', icon: 'i-lucide-flag', barClass: 'bg-inverted' },
  CANCELLED: { label: 'Dibatalkan', color: 'neutral', icon: 'i-lucide-ban', barClass: 'bg-muted' }
}

// Status yang belum dikenal FE tetap tampil dengan teks aslinya, tidak error
export function getWoStatus(status) {
  return WO_STATUS[status] ?? { label: status ?? '-', color: 'neutral', icon: 'i-lucide-circle-help', barClass: 'bg-accented' }
}

// Start shift (APPROVED → IN_PROGRESS) dan finish shift (IN_PROGRESS → FINISHED)
// dijalankan Operator dari Playground, jadi tidak ada di tabel ini.
export const WO_ACTIONS = {
  submit: { label: 'Ajukan', icon: 'i-lucide-send', from: ['DRAFT'], permission: 'workorder:write' },
  approve: { label: 'Setujui', icon: 'i-lucide-check', from: ['WAITING_APPROVAL'], permission: 'workorder:approve' },
  reject: { label: 'Tolak', icon: 'i-lucide-x', from: ['WAITING_APPROVAL'], permission: 'workorder:approve', needsReason: true },
  cancel: {
    label: 'Batalkan',
    icon: 'i-lucide-ban',
    from: ['DRAFT', 'WAITING_APPROVAL', 'APPROVED', 'IN_PROGRESS'],
    permission: 'workorder:approve',
    needsReason: true
  }
}

/**
 * Aksi yang boleh tampil untuk satu WO.
 * `can` adalah pemeriksa izin, biasanya auth.can.
 * Contoh: availableActions('WAITING_APPROVAL', auth.can) untuk Supervisor
 *   → [{ key: 'approve', ... }, { key: 'reject', ... }, { key: 'cancel', ... }]
 */
export function availableActions(status, can) {
  return Object.entries(WO_ACTIONS)
    .filter(([, action]) => action.from.includes(status) && can(action.permission))
    .map(([key, action]) => ({ key, ...action }))
}

// Label aksi di riwayat status (history[].action dari BE)
export const WO_HISTORY_ACTIONS = {
  CREATE: 'Dibuat',
  GENERATE: 'Dibentuk dari rencana bulanan',
  SUBMIT: 'Diajukan',
  APPROVE: 'Disetujui',
  REJECT: 'Ditolak',
  CANCEL: 'Dibatalkan',
  START: 'Start shift',
  FINISH: 'Finish shift',
  FORCE_FINISH: 'Diakhiri paksa'
}
