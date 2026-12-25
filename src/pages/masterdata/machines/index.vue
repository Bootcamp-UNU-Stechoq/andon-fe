<script setup>
import MasterdataCrud from '../../../components/MasterdataCrud.vue'
import { MASTERDATA_CONFIG } from '../../../config/masterdata'

definePage({ meta: { title: 'Mesin', permission: 'masterdata:read' } })

const config = MASTERDATA_CONFIG.machines
</script>

<template>
  <MasterdataCrud :config="config" />
</template>
