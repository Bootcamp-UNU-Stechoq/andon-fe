<script setup>
import { computed } from 'vue'
import { useAuthStore } from '../stores/auth'
import { filterMenu } from '../config/menu'

const auth = useAuthStore()

// Kartu pintasan diambil dari menu yang izinnya dimiliki pengguna
const shortcuts = computed(() => filterMenu(auth.can)
  .flatMap(item => item.children ?? [item])
  .filter(item => item.to !== '/'))
</script>

<template>
  <UDashboardPanel id="home">
    <template #header>
      <UDashboardNavbar title="Beranda">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <div class="max-w-4xl space-y-6">
        <div class="space-y-2">
          <h1 class="text-2xl font-semibold text-highlighted">
            Halo, {{ auth.user?.name }}
          </h1>
          <p class="text-muted">
            Starter repo Andon Monitoring System & OEE, Bootcamp STECHOQ × UNU.
            Halaman ini cuma sambutan, silakan ganti sesuai kebutuhan tim.
          </p>
        </div>

        <UPageGrid class="sm:grid-cols-2 lg:grid-cols-3">
          <UPageCard
            v-for="item in shortcuts"
            :key="item.to"
            :title="item.label"
            :to="item.to"
            :icon="item.icon ?? 'i-lucide-arrow-right'"
            variant="subtle"
          />
        </UPageGrid>

        <UPageCard title="Cara menjalankan" variant="subtle">
          <p class="text-muted">
            Jalankan <code>pnpm dev:all</code> untuk menyalakan API tiruan (REST dan Socket.IO di port 3000) dan aplikasi sekaligus.
            Penjelasan folder dan pola ada di <code>README.md</code> dan <code>docs/KONVENSI.md</code>.
          </p>
        </UPageCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
