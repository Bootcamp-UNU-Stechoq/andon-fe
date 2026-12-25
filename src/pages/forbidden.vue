<script setup>
import PageNavbar from '../components/PageNavbar.vue'
import { useAuthStore } from '../stores/auth'

definePage({ meta: { title: 'Akses ditolak' } })

const auth = useAuthStore()
</script>

<template>
  <UDashboardPanel id="forbidden">
    <template #header>
      <PageNavbar title="Akses ditolak" />
    </template>

    <template #body>
      <UError
        icon="i-lucide-shield-x"
        :error="{ statusCode: 403, statusMessage: 'Akses ditolak', message: 'Akun Anda tidak punya izin untuk membuka halaman ini. Hubungi admin bila menurut Anda ini keliru.' }"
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
