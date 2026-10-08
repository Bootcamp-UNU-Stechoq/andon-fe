<script setup lang="ts">
import { computed, ref } from 'vue'
import type { NavigationMenuItem } from '@nuxt/ui'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'

const auth = useAuthStore()
const open = ref(false)

// Sidebar di layar kecil ditutup setiap kali menu dipilih
function withCloseOnSelect(items: NavigationMenuItem[]): NavigationMenuItem[] {
  return items.map(item => ({
    ...item,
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
