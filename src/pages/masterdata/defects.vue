<script setup>
import MasterdataCrud from '../../components/MasterdataCrud.vue'
import { MASTERDATA_CONFIG } from '../../config/masterdata'

definePage({ meta: { title: 'Defect', permission: 'masterdata:read' } })

const config = MASTERDATA_CONFIG.defects
</script>

<template>
  <MasterdataCrud :config="config" />
</template>
