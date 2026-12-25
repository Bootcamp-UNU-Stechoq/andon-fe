<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import type { NavigationMenuItem } from '@nuxt/ui'
import AttentionSlideover from '../components/AttentionSlideover.vue'
import { useDashboard } from '../composables/useDashboard'
import { useLineAlerts } from '../composables/useLineAlerts'
import { useQuickSearch } from '../composables/useQuickSearch'
import { useAttentionStore } from '../stores/attention'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'

type MenuItem = NavigationMenuItem & { bottom?: boolean, children?: NavigationMenuItem[] }

const auth = useAuthStore()
const route = useRoute()
const open = ref(false)

// Pintasan papan ketik dan panel "Perlu tindakan"
useDashboard()

// Abnormality baru di lini mana pun tampil sebagai toast (Supervisor, Admin, Display)
useLineAlerts()

// Lencana dan lonceng "Perlu tindakan": tiap menit, hanya saat tab terlihat
const attention = useAttentionStore()
const visibility = useDocumentVisibility()
onMounted(attention.refresh)
useIntervalFn(() => {
  if (visibility.value === 'visible') attention.refresh()
}, 60_000)

// `badge: 'approvals'` di config/menu.js → jumlahnya; 0 tidak ditampilkan
function badgeOf(item: MenuItem) {
  if (item.badge !== 'approvals' || attention.waitingTotal === 0) return undefined
  return { label: String(attention.waitingTotal), color: 'warning' as const, variant: 'subtle' as const }
}

// Sidebar di layar kecil ditutup setiap kali menu dipilih. Grup hanya
// membuka dan menutup isinya, jadi tidak ikut menutup sidebar.
function toItems(items: MenuItem[]): NavigationMenuItem[] {
  return items.map((item) => {
    const copy: MenuItem = { ...item, badge: badgeOf(item) }
    delete copy.bottom
    if (item.children) return { ...copy, value: item.label, children: toItems(item.children) }
    return { ...copy, onSelect: () => { open.value = false } }
  })
}

// Hanya menu yang izinnya dimiliki pengguna. Dihitung ulang setiap kali
// izin berubah, misalnya setelah login ulang dengan akun lain.
const menu = computed(() => filterMenu(auth.can) as MenuItem[])
const links = computed(() => [
  toItems(menu.value.filter(item => !item.bottom)),
  toItems(menu.value.filter(item => item.bottom))
])

// Grup yang memuat halaman sekarang selalu terbuka, juga bila halamannya
// dibuka dari palet perintah atau tautan
const openGroups = ref<string[]>([])
watch([() => route.path, menu], ([path]) => {
  const group = menu.value.find(item => item.children?.some(child => path.startsWith(String(child.to))))
  if (group?.label && !openGroups.value.includes(group.label)) openGroups.value = [...openGroups.value, group.label]
}, { immediate: true })

const { term, groups, loading: searching } = useQuickSearch()
</script>

<template>
  <UDashboardGroup unit="rem" storage="local" class="top-(--offline-banner-height,0px) *:min-h-0">
    <UDashboardSidebar
      id="default"
      v-model:open="open"
      collapsible
      resizable
      class="bg-elevated/25"
      :ui="{ footer: 'lg:border-t lg:border-default' }"
    >
      <template #header="{ collapsed }">
        <RouterLink
          to="/"
          class="flex min-w-0 items-center gap-2 rounded-md px-1.5 font-semibold text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
          aria-label="Andon & OEE, ke beranda"
        >
          <img src="/logo.svg" alt="" class="size-6 shrink-0">
          <span v-if="!collapsed" class="truncate">Andon & OEE</span>
        </RouterLink>
      </template>

      <template #default="{ collapsed }">
        <UDashboardSearchButton :collapsed="collapsed" class="bg-transparent ring-default" />

        <UNavigationMenu
          v-model="openGroups"
          :collapsed="collapsed"
          :items="links[0]"
          orientation="vertical"
          tooltip
          popover
        />

        <UNavigationMenu
          v-if="links[1].length"
          :collapsed="collapsed"
          :items="links[1]"
          orientation="vertical"
          tooltip
          popover
          class="mt-auto"
        />
      </template>

      <template #footer="{ collapsed }">
        <UserMenu :collapsed="collapsed" />
      </template>
    </UDashboardSidebar>

    <UDashboardSearch
      v-model:search-term="term"
      :groups="groups"
      :loading="searching"
      placeholder="Cari halaman, nomor WO, mesin, atau part…"
    />

    <RouterView />

    <AttentionSlideover />
  </UDashboardGroup>
</template>
