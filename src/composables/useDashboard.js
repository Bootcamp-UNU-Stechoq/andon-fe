import { ref, watch } from 'vue'
import { createSharedComposable } from '@vueuse/core'
import { useRoute, useRouter } from 'vue-router'
import { useAttentionStore } from '../stores/attention'
import { useAuthStore } from '../stores/auth'

/**
 * Keadaan bersama seluruh dashboard: panel "Perlu tindakan" dan pintasan
 * papan ketik. Dipasang oleh layouts/default.vue, dipakai PageNavbar.
 *
 *   N        buka atau tutup panel "Perlu tindakan"
 *   G lalu … pindah halaman (B Beranda, W Work order, A Andon, O OEE)
 *
 * Pintasan diabaikan saat kursor ada di kotak isian (bawaan defineShortcuts).
 */
export const useDashboard = createSharedComposable(() => {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const attention = useAttentionStore()
  const notificationsOpen = ref(false)

  const go = (path, permission) => () => {
    if (!permission || auth.can(permission)) router.push(path)
  }

  defineShortcuts({
    'g-b': go('/'),
    'g-w': go('/work-orders', 'workorder:read'),
    'g-a': go('/andon', 'andon:read'),
    'g-o': go('/analytics/oee', 'analytics:read'),
    'n': () => {
      if (attention.allowed) notificationsOpen.value = !notificationsOpen.value
    }
  })

  // Berpindah halaman menutup panel, termasuk lewat tautan di dalamnya
  watch(() => route.path, () => {
    notificationsOpen.value = false
  })

  return { notificationsOpen }
})
