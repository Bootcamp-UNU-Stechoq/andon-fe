<script setup>
// Semua alamat yang tidak dikenal. Pengguna yang belum login diarahkan ke
// halaman login lebih dulu oleh router/guards.js.
import PageNavbar from '../components/PageNavbar.vue'
import { useAuthStore } from '../stores/auth'

definePage({ meta: { title: 'Halaman tidak ditemukan' } })

const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="not-found">
    <template #header>
      <PageNavbar title="Halaman tidak ditemukan" />
    </template>

    <template #body>
      <UError
        :error="{ statusCode: 404, statusMessage: 'Halaman tidak ditemukan', message: `Tidak ada halaman di ${$route.path}. Periksa kembali tautannya.` }"
        class="min-h-0 flex-1"
      >
        <!-- Bukan prop `clear`: tombol bawaannya memakai clearError milik Nuxt -->
        <template #links>
          <UButton
            :to="auth.homePath"
            label="Ke halaman awal"
            icon="i-lucide-arrow-left"
            size="lg"
          />
        </template>
      </UError>
    </template>
  </UDashboardPanel>
</template>
