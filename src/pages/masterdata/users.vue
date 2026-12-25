<script setup>
import MasterdataCrud from '../../components/MasterdataCrud.vue'
import { MASTERDATA_CONFIG } from '../../config/masterdata'

definePage({ meta: { title: 'Pengguna', permission: 'user:read' } })

const config = MASTERDATA_CONFIG.users
</script>

<template>
  <MasterdataCrud :config="config" />
</template>
