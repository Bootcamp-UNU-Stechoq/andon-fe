import axios from 'axios'

// Alamat server dibaca dari berkas .env. Bila kosong, pakai port BE lokal.
// API tiruan (json-server) dan BE sungguhan sama-sama memakai port 3000,
// jadi berpindah ke BE cukup dengan mengganti VITE_API_URL.
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

// Satu instance Axios untuk seluruh aplikasi, supaya alamat server
// dan pengaturan lain cukup diubah di satu tempat.
const client = axios.create({
  // Semua endpoint BE berada di bawah /api/v1
  baseURL: `${API_URL}/api/v1`
})

export default client
