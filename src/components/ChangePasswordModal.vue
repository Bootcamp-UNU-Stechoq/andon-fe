<script setup>
/*
 * Ganti kata sandi sendiri, dibuka dari menu pengguna.
 * Setelah berhasil, sesi di perangkat lain berakhir; sesi ini berlanjut.
 *
 * Contoh: <ChangePasswordModal v-model:open="passwordOpen" />
 */
import { reactive, ref, useTemplateRef, watch } from 'vue'
import { z } from 'zod'
import { useAuthStore } from '../stores/auth'
import { setFormErrors } from '../utils/formErrors'
import PasswordInput from './PasswordInput.vue'

const open = defineModel('open', { type: Boolean, default: false })

const auth = useAuthStore()
const toast = useToast()
const form = useTemplateRef('form')
const state = reactive({ currentPassword: '', newPassword: '', confirmation: '' })
const saving = ref(false)
const errorMessage = ref('')

// Batas 72 dari BE: bcrypt mengabaikan karakter setelahnya
const schema = z.object({
  currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi'),
  newPassword: z.string().min(8, 'Minimal 8 karakter').max(72, 'Maksimal 72 karakter'),
  confirmation: z.string().min(1, 'Ulangi kata sandi baru')
}).superRefine((value, ctx) => {
  if (value.newPassword && value.newPassword === value.currentPassword) {
    ctx.addIssue({ code: 'custom', path: ['newPassword'], message: 'Harus berbeda dari kata sandi saat ini' })
  }
  if (value.confirmation && value.confirmation !== value.newPassword) {
    ctx.addIssue({ code: 'custom', path: ['confirmation'], message: 'Tidak sama dengan kata sandi baru' })
  }
})

// Isian selalu dikosongkan, juga saat ditutup, agar kata sandi tidak tertinggal di memori form
watch(open, () => {
  Object.assign(state, { currentPassword: '', newPassword: '', confirmation: '' })
  errorMessage.value = ''
})

async function onSubmit(event) {
  saving.value = true
  errorMessage.value = ''
  try {
    await auth.changePassword(event.data)
    open.value = false
    toast.add({
      title: 'Kata sandi diganti',
      description: 'Perangkat lain yang memakai akun ini akan diminta masuk lagi dalam beberapa menit.',
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (error) {
    // 400 menempel di field; selain itu (429, server mati) tampil di atas tombol
    if (!setFormErrors(form.value, error)) errorMessage.value = error.message
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Ganti kata sandi"
    description="Perangkat lain yang memakai akun ini akan diminta masuk lagi dalam beberapa menit."
    :ui="{ footer: 'justify-end' }"
  >
    <template #body>
      <UForm
        id="change-password-form"
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="onSubmit"
      >
        <!-- Pengelola kata sandi membutuhkan nama akun di form yang sama -->
        <input
          type="text"
          autocomplete="username"
          :value="auth.user?.email"
          class="hidden"
          readonly
        >
        <UFormField label="Kata sandi saat ini" name="currentPassword" required>
          <PasswordInput v-model="state.currentPassword" autocomplete="current-password" />
        </UFormField>
        <UFormField
          label="Kata sandi baru"
          name="newPassword"
          help="Minimal 8 karakter"
          required
        >
          <PasswordInput v-model="state.newPassword" autocomplete="new-password" />
        </UFormField>
        <UFormField label="Ulangi kata sandi baru" name="confirmation" required>
          <PasswordInput v-model="state.confirmation" autocomplete="new-password" />
        </UFormField>

        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :title="errorMessage"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        label="Batal"
        color="neutral"
        variant="outline"
        @click="open = false"
      />
      <UButton
        type="submit"
        form="change-password-form"
        label="Ganti kata sandi"
        :loading="saving"
      />
    </template>
  </UModal>
</template>
