<script setup>
import MasterdataCrud from '../../components/MasterdataCrud.vue'
import { MASTERDATA_CONFIG } from '../../config/masterdata'

definePage({ meta: { title: 'Abnormality', permission: 'masterdata:read' } })

const config = MASTERDATA_CONFIG.abnormalities
</script>

<template>
  <MasterdataCrud :config="config" />
</template>
