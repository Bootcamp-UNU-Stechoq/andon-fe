<script setup>
import { useAuthStore } from '../stores/auth'

definePage({ meta: { title: 'Akses ditolak' } })

const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="forbidden">
    <template #header>
      <UDashboardNavbar title="Akses ditolak">
        <template #leading>
          <UDashboardSidebarCollapse />
        </template>
      </UDashboardNavbar>
    </template>

    <template #body>
      <UEmpty
        icon="i-lucide-shield-x"
        title="Anda tidak punya akses ke halaman ini"
        description="Akun Anda tidak punya izin untuk membuka halaman ini. Hubungi admin bila menurut Anda ini keliru."
        :actions="[{ label: 'Kembali ke beranda', to: auth.homePath, icon: 'i-lucide-arrow-left' }]"
        class="my-auto"
      />
    </template>
  </UDashboardPanel>
</template>
