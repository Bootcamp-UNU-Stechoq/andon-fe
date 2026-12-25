<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { DropdownMenuItem } from '@nuxt/ui'
import { useColorMode } from '@vueuse/core'
import { useAuthStore } from '../stores/auth'
import ChangePasswordModal from './ChangePasswordModal.vue'

defineProps<{
  collapsed?: boolean
  // 'xl' untuk layar sentuh (layout kiosk)
  size?: 'md' | 'xl'
}>()

// emitAuto: 'auto' tetap terbaca sebagai pilihan "Ikuti perangkat", bukan hasilnya
const colorMode = useColorMode({ emitAuto: true })
const auth = useAuthStore()
const router = useRouter()
const toast = useToast()

const passwordOpen = ref(false)

const user = computed(() => ({
  name: auth.user?.name ?? 'Tamu',
  avatar: { alt: auth.user?.name ?? 'Tamu' } // inisial nama
}))

async function onLogout() {
  try {
    await auth.logout()
  } catch {
    toast.add({ title: 'Sesi lokal berakhir. Server gagal mengonfirmasi logout.', color: 'error' })
  } finally {
    await router.push('/login')
  }
}

const MODES = [
  { value: 'light', label: 'Terang', icon: 'i-lucide-sun' },
  { value: 'dark', label: 'Gelap', icon: 'i-lucide-moon' },
  { value: 'auto', label: 'Ikuti perangkat', icon: 'i-lucide-monitor-smartphone' }
] as const

const items = computed<DropdownMenuItem[][]>(() => ([[{
  type: 'label',
  label: user.value.name,
  description: [auth.role, auth.user?.nik].filter(Boolean).join(' · '),
  avatar: user.value.avatar
}], [{
  label: 'Tampilan',
  icon: 'i-lucide-sun-moon',
  children: MODES.map(mode => ({
    label: mode.label,
    icon: mode.icon,
    type: 'checkbox' as const,
    checked: colorMode.value === mode.value,
    onSelect(e: Event) {
      e.preventDefault()
      colorMode.value = mode.value
    }
  }))
}, {
  label: 'Ganti kata sandi',
  icon: 'i-lucide-key-round',
  onSelect: () => { passwordOpen.value = true }
}], [{
  label: 'Keluar',
  icon: 'i-lucide-log-out',
  color: 'error',
  onSelect: onLogout
}]]))
</script>

<template>
  <UDropdownMenu
    :items="items"
    :content="{ align: 'center', collisionPadding: 12 }"
    :ui="{ content: collapsed ? 'w-56' : 'w-(--reka-dropdown-menu-trigger-width)' }"
  >
    <UButton
      v-bind="{
        ...user,
        label: collapsed ? undefined : user?.name,
        trailingIcon: collapsed ? undefined : 'i-lucide-chevrons-up-down'
      }"
      :aria-label="`Menu akun ${user.name}`"
      color="neutral"
      variant="ghost"
      :size="size"
      block
      :square="collapsed"
      class="data-[state=open]:bg-elevated"
      :class="size === 'xl' ? 'min-h-16 min-w-16 justify-center' : ''"
      :ui="{
        trailingIcon: 'text-dimmed'
      }"
    />
  </UDropdownMenu>

  <ChangePasswordModal v-model:open="passwordOpen" />
</template>
