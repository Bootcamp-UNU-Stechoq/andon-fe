<script setup>
// Semua alamat yang tidak dikenal. Pengguna yang belum login diarahkan ke
// halaman login lebih dulu oleh router/guards.js.
import { useAuthStore } from '../stores/auth'

definePage({ meta: { title: 'Halaman tidak ditemukan' } })

const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="not-found">
    <template #header>
      <UDashboardNavbar title="Halaman tidak ditemukan">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <UEmpty
        icon="i-lucide-map-pin-off"
        title="Alamat ini tidak ada"
        :description="`Tidak ada halaman di ${$route.path}. Periksa kembali tautannya.`"
        :actions="[{ label: 'Ke halaman awal', to: auth.homePath, icon: 'i-lucide-arrow-left' }]"
        variant="naked"
        class="my-auto"
      />
    </template>
  </UDashboardPanel>
</template>
