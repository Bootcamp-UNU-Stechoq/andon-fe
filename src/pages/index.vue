<script setup>
const steps = [
  { label: 'Jalankan API tiruan (json-server) di terminal pertama', command: 'pnpm mock' },
  { label: 'Jalankan aplikasi di terminal kedua', command: 'pnpm dev' }
]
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
      <div class="max-w-3xl space-y-6">
        <div class="space-y-2">
          <h1 class="text-2xl font-semibold text-highlighted">
            Andon Monitoring System & OEE
          </h1>
          <p class="text-muted">
            Starter repo frontend Bootcamp STECHOQ × UNU. Halaman ini cuma sambutan, silakan ganti sesuai kebutuhan tim.
          </p>
        </div>

        <UPageCard title="Cara menjalankan" variant="subtle">
          <ol class="list-decimal space-y-3 ps-5">
            <li v-for="step in steps" :key="step.command">
              <p>{{ step.label }}</p>
              <code class="mt-1 inline-block rounded bg-elevated px-2 py-1 text-sm">{{ step.command }}</code>
            </li>
          </ol>
        </UPageCard>

        <UPageCard title="Struktur folder" variant="subtle">
          <p class="text-muted">
            Penjelasan tiap folder ada di bagian <strong>Peta folder</strong> pada berkas <code>README.md</code> di akar repo.
          </p>
          <p class="text-muted">
            API tiruan berjalan di <code>http://localhost:3000</code>. Coba buka <code>http://localhost:3000/api/v1/machines</code> di browser.
          </p>
        </UPageCard>
      </div>
    </template>
  </UDashboardPanel>
</template>
