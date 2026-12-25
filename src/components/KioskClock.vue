<script setup>
/*
 * Jam layar kiosk (header 4.1), selalu WIB apa pun zona waktu perangkat.
 * Hanya komponen ini yang dirender ulang tiap detik, bukan grafik dan tabel
 * di halaman. Tanggal disembunyikan di ponsel.
 */
import { computed } from 'vue'
import { useNow } from '@vueuse/core'

const now = useNow({ interval: 1000 })
// Dibuat sekali di luar computed: membuat Intl.DateTimeFormat tiap detik boros
const dateFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'full' })
const timeFormat = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', timeStyle: 'medium' })
const date = computed(() => dateFormat.format(now.value))
const time = computed(() => timeFormat.format(now.value))
</script>

<template>
  <span class="tabular-nums"><span class="me-2 hidden sm:inline">{{ date }}</span>{{ time }} WIB</span>
</template>
