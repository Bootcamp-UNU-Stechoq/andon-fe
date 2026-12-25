<script setup>
// Panel samping "Perlu tindakan", dibuka dari lonceng di bilah judul atau tombol N.
import { useDashboard } from '../composables/useDashboard'
import AttentionList from './AttentionList.vue'

const { notificationsOpen } = useDashboard()
</script>

<template>
  <USlideover
    v-model:open="notificationsOpen"
    title="Perlu tindakan"
    description="Mesin bermasalah dan work order yang menunggu persetujuan"
    :ui="{ body: 'p-0 sm:p-0' }"
  >
    <template #body>
      <AttentionList />
    </template>
  </USlideover>
</template>
