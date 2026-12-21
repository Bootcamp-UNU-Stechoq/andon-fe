<script setup>
import { computed, reactive, ref, useTemplateRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { z } from 'zod'
import { useAuthStore } from '../stores/auth'
import { setFormErrors } from '../utils/formErrors'

// Halaman publik dengan layout polos (tanpa sidebar)
definePage({ meta: { public: true, layout: 'blank' } })

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

// Aturan validasi di klien. Pesan ditulis dalam bahasa Indonesia
// karena ditampilkan langsung di bawah field.
const schema = z.object({
  email: z.email('Masukkan email yang valid'),
  password: z.string().min(1, 'Kata sandi wajib diisi')
})

const state = reactive({
  email: '',
  password: ''
})

const form = useTemplateRef('form')
const loading = ref(false)
const errorMessage = ref('')

// Akun contoh hanya ditampilkan saat pengembangan (pnpm dev). Kata sandinya
// ikut di balik import.meta.env.DEV agar teks itu tidak tertanam di hasil
// build produksi (audit bundle P11).
const showDemoAccounts = import.meta.env.DEV
const demoAccounts = ['admin', 'supervisor', 'operator', 'display']
const demoPassword = import.meta.env.DEV ? 'password123' : ''

function fillDemo(name) {
  state.email = `${name}@contoh.id`
  state.password = demoPassword
}

// Hanya terima alamat internal ('/...') agar ?redirect= tidak bisa dipakai
// untuk mengarahkan pengguna ke situs lain
function safeRedirect(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null
}

function goNext() {
  return router.replace(safeRedirect(route.query.redirect) ?? auth.homePath)
}

// Pesan di atas form: token habis, atau server mati saat memulihkan sesi
const notice = computed(() => {
  if (auth.restoreError) {
    return { color: 'warning', title: auth.restoreError.message, description: 'Sesi Anda masih tersimpan. Coba lagi saat server sudah bisa dihubungi.' }
  }
  if (auth.logoutReason === 'expired') {
    return { color: 'info', title: 'Sesi berakhir, silakan masuk lagi', description: 'Data yang belum terkirim tetap tersimpan di perangkat ini.' }
  }
  return null
})

const retrying = ref(false)

async function retryRestore() {
  retrying.value = true
  try {
    await auth.restore()
    if (auth.isAuthenticated) await goNext()
  } finally {
    retrying.value = false
  }
}

// @submit hanya terpanggil bila validasi schema lolos
async function onSubmit(event) {
  loading.value = true
  errorMessage.value = ''

  try {
    await auth.login(event.data.email, event.data.password)
    await goNext()
  } catch (error) {
    // INVALID_CREDENTIALS dan error lain tampil di atas tombol;
    // VALIDATION_ERROR juga ditempelkan ke field yang bersangkutan
    errorMessage.value = error.message
    setFormErrors(form.value, error)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="flex min-h-svh items-center justify-center p-4">
    <UPageCard class="w-full max-w-sm" variant="subtle">
      <div class="space-y-1 text-center">
        <img src="/logo.svg" alt="" class="mx-auto size-10">
        <h1 class="text-xl font-semibold text-highlighted">
          Masuk
        </h1>
        <p class="text-sm text-muted">
          Andon Monitoring System & OEE
        </p>
      </div>

      <UAlert
        v-if="notice"
        :color="notice.color"
        variant="subtle"
        icon="i-lucide-info"
        :title="notice.title"
        :description="notice.description"
        :actions="auth.restoreError ? [{ label: 'Coba lagi', icon: 'i-lucide-refresh-cw', loading: retrying, onClick: retryRestore }] : undefined"
      />

      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <UFormField label="Email" name="email" required>
          <UInput
            v-model="state.email"
            type="email"
            autocomplete="username"
            placeholder="nama@perusahaan.id"
            class="w-full"
          />
        </UFormField>

        <UFormField label="Kata sandi" name="password" required>
          <UInput
            v-model="state.password"
            type="password"
            autocomplete="current-password"
            class="w-full"
          />
        </UFormField>

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />

        <UButton
          type="submit"
          label="Masuk"
          block
          :loading="loading"
        />
      </UForm>

      <div v-if="showDemoAccounts" class="space-y-2 border-t border-default pt-4">
        <p class="text-xs text-muted">
          Akun contoh API tiruan (kata sandi <code>{{ demoPassword }}</code>):
        </p>
        <div class="flex flex-wrap gap-2">
          <UButton
            v-for="name in demoAccounts"
            :key="name"
            :label="name"
            size="xs"
            color="neutral"
            variant="outline"
            @click="fillDemo(name)"
          />
        </div>
      </div>
    </UPageCard>
  </div>
</template>
