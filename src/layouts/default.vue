<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import type { NavigationMenuItem } from '@nuxt/ui'
import { useLineAlerts } from '../composables/useLineAlerts'
import { useApprovalsStore } from '../stores/approvals'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'

const auth = useAuthStore()
const open = ref(false)

// Abnormality baru di lini mana pun tampil sebagai toast (Supervisor, Admin, Display)
useLineAlerts()

// Lencana WO menunggu persetujuan: tiap menit, hanya saat tab terlihat
const approvals = useApprovalsStore()
const visibility = useDocumentVisibility()
onMounted(approvals.refresh)
useIntervalFn(() => {
  if (visibility.value === 'visible') approvals.refresh()
}, 60_000)

// `badge: 'approvals'` di config/menu.js → jumlahnya; 0 tidak ditampilkan
function badgeOf(item: NavigationMenuItem) {
  if (item.badge !== 'approvals' || approvals.waiting === 0) return undefined
  return { label: String(approvals.waiting), color: 'warning' as const, variant: 'subtle' as const }
}

// Sidebar di layar kecil ditutup setiap kali menu dipilih
function withCloseOnSelect(items: NavigationMenuItem[]): NavigationMenuItem[] {
  return items.map(item => ({
    ...item,
    badge: badgeOf(item),
    onSelect: () => {
      open.value = false
    },
    children: item.children ? withCloseOnSelect(item.children) : undefined
  }))
}

// Hanya menu yang izinnya dimiliki pengguna. Dihitung ulang setiap kali
// izin berubah, misalnya setelah login ulang dengan akun lain.
const links = computed(() => withCloseOnSelect(filterMenu(auth.can) as NavigationMenuItem[]))

const groups = computed(() => [{
  id: 'links',
  label: 'Buka halaman',
  items: links.value
    .flatMap(item => item.children ?? [item])
    .map(item => ({ label: item.label, icon: item.icon, to: item.to }))
}])
</script>

<template>
  <UDashboardGroup unit="rem" storage="local">
    <UDashboardSidebar
      id="default"
      v-model:open="open"
      collapsible
      resizable
      class="bg-elevated/25"
      :ui="{ footer: 'lg:border-t lg:border-default' }"
    >
      <template #header="{ collapsed }">
        <RouterLink to="/" class="flex items-center gap-2 px-1.5 font-semibold text-highlighted">
          <img src="/logo.svg" alt="" class="size-6 shrink-0">
          <span v-if="!collapsed" class="truncate">Andon & OEE</span>
        </RouterLink>
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton :collapsed="collapsed" class="bg-transparent ring-default" />

        <UNavigationMenu
          :collapsed="collapsed"
          :items="links"
          orientation="vertical"
          tooltip
          popover
        />
      </template>

      <template #footer="{ collapsed }">
        <UserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <UDashboardSearch :groups="groups" />

    <RouterView />
  </UDashboardGroup>
</template>
