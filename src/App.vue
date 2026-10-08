<script setup lang="ts">
import { computed } from 'vue'
import { useHead } from '@unhead/vue'
import { useColorMode } from '@vueuse/core'
import { id } from '@nuxt/ui/locale'

const colorMode = useColorMode()
const themeColor = computed(() => colorMode.value === 'dark' ? '#18181b' : '#ffffff')

useHead({
  meta: [
    { name: 'theme-color', content: themeColor }
  ]
})
</script>

<template>
  <Suspense>
    <!-- Teks bawaan komponen Nuxt UI (Cari…, Tidak ada data, dll.) dalam bahasa Indonesia -->
    <UApp :locale="id">
      <RouterView />
    </UApp>
  </Suspense>
</template>
