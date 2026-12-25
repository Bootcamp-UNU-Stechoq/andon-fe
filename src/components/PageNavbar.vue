<script setup>
/*
 * Bilah judul semua halaman ber-sidebar: tombol ciutkan sidebar, tombol
 * kembali (halaman detail), judul, aksi halaman, dan lonceng "Perlu tindakan".
 *
 * Contoh:
 *   <PageNavbar title="Shift">
 *     <UButton label="Tambah shift" icon="i-lucide-plus" />
 *   </PageNavbar>
 *   <PageNavbar :title="wo.number" back="/work-orders" back-label="Kembali ke daftar work order" />
 */
import { useDashboard } from '../composables/useDashboard'
import { useAttentionStore } from '../stores/attention'

defineProps({
  title: { type: String, required: true },
  back: { type: String, default: null },
  backLabel: { type: String, default: 'Kembali' }
})

const { notificationsOpen } = useDashboard()
const attention = useAttentionStore()
</script>

<template>
  <UDashboardNavbar :title="title" :ui="{ right: 'gap-2' }">
    <template #leading>
      <UDashboardSidebarCollapse />
      <UButton
        v-if="back"
        :to="back"
        icon="i-lucide-arrow-left"
        color="neutral"
        variant="ghost"
        :aria-label="backLabel"
      />
    </template>

    <template #trailing>
      <slot name="trailing" />
    </template>

    <template #right>
      <slot />
      <UTooltip v-if="attention.allowed" text="Perlu tindakan" :kbds="['N']">
        <UButton
          color="neutral"
          variant="ghost"
          square
          :aria-label="attention.total ? `Perlu tindakan, ${attention.total} hal` : 'Perlu tindakan'"
          @click="notificationsOpen = true"
        >
          <UChip :show="attention.total > 0" color="error" inset>
            <UIcon name="i-lucide-bell" class="size-5 shrink-0" />
          </UChip>
        </UButton>
      </UTooltip>
    </template>
  </UDashboardNavbar>
</template>
