<script setup>
// Baris filter di bawah judul halaman. UDashboardToolbar bawaan tetap satu
// baris dan menggulir ke samping, sehingga filter tersembunyi di ponsel; di
// sini isinya turun ke baris berikutnya.
</script>

<template>
  <UDashboardToolbar :ui="{ root: 'py-2 overflow-x-visible' }">
    <div class="flex w-full flex-wrap items-center gap-2">
      <slot />
    </div>
  </UDashboardToolbar>
</template>
