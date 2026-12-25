import { onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import { acquireSocket, releaseSocket } from '../realtime/socket'

/**
 * Peringatan abnormality baru di lini mana pun, tampil sebagai toast di
 * semua halaman ber-sidebar. Hanya untuk pemegang andon:read (Supervisor,
 * Admin, Display). Layar kiosk punya bannernya sendiri.
 */
export function useLineAlerts() {
  if (!useAuthStore().can('andon:read')) return

  const toast = useToast()
  const router = useRouter()
  const socket = acquireSocket('/andon')

  function onAlert(alert) {
    toast.add({
      // Satu mesin satu toast: kejadian beruntun tidak menumpuk
      id: `alert-${alert.machineCode}`,
      title: `${alert.machineCode} berhenti: ${alert.abnormalityName}`,
      description: alert.machineName,
      color: 'error',
      icon: 'i-lucide-siren',
      duration: 15000,
      actions: [{
        label: 'Buka Andon',
        color: 'error',
        variant: 'outline',
        onClick: () => router.push(`/andon/${alert.machineCode}`)
      }]
    })
  }

  socket.on('alert:line', onAlert)
  onUnmounted(() => {
    socket.off('alert:line', onAlert)
    releaseSocket('/andon')
  })
}
