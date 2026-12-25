import ConfirmModal from '../components/ConfirmModal.vue'

/**
 * Meminta konfirmasi sebelum aksi yang berdampak ke orang lain.
 *
 * Contoh:
 *   const confirm = useConfirm()
 *   confirm({
 *     title: 'Nonaktifkan mesin MC-01?',
 *     description: 'Mesin ini tidak bisa dipilih lagi untuk work order baru.',
 *     confirmLabel: 'Nonaktifkan',
 *     action: () => save()   // kembalikan false bila gagal agar modal tetap terbuka
 *   })
 */
export function useConfirm() {
  const overlay = useOverlay()
  return options => overlay.create(ConfirmModal, { destroyOnClose: true }).open(options).result
}
