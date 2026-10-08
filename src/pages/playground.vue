<script setup>
// Placeholder Operator Playground. Fitur sebenarnya dibangun tim.
// Pola pengiriman Shoot dan perubahan keadaan lewat Socket.IO /production,
// termasuk saat koneksi putus, ada di /contoh/antrean.
definePage({ meta: { layout: 'kiosk', permission: 'production:operate' } })

// Contoh susunan tombol sesuai kaidah layar sentuh (lihat layouts/kiosk.vue)
const actions = [
  { label: 'Shoot', icon: 'i-lucide-circle-play', color: 'primary' },
  { label: 'NG', icon: 'i-lucide-circle-x', color: 'error' },
  { label: 'Abnormality', icon: 'i-lucide-triangle-alert', color: 'warning' },
  { label: 'Istirahat', icon: 'i-lucide-coffee', color: 'neutral' },
  { label: 'Setup', icon: 'i-lucide-wrench', color: 'info' }
]
</script>

<template>
  <!-- Judul diisi ke bilah atas layout kiosk -->
  <Teleport defer to="#kiosk-title">
    Operator Playground
  </Teleport>

  <div class="flex flex-1 flex-col gap-6">
    <UAlert
      color="info"
      variant="subtle"
      icon="i-lucide-info"
      title="Placeholder"
      description="Halaman ini belum terhubung ke API. Contoh start shift, Shoot, dan abnormality dengan antrean offline ada di menu Contoh → Antrean event."
    />

    <div class="grid flex-1 grid-cols-2 gap-6 lg:grid-cols-5">
      <UButton
        v-for="action in actions"
        :key="action.label"
        :label="action.label"
        :icon="action.icon"
        :color="action.color"
        size="xl"
        disabled
        class="min-h-32 flex-col justify-center text-2xl"
        :ui="{ leadingIcon: 'size-10' }"
      />
    </div>
  </div>
</template>
