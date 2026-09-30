# Andon Monitoring System & OEE: Frontend

Starter repo frontend untuk **Bootcamp STECHOQ × UNU**. Repo ini berisi kerangka aplikasi dan contoh pola. Fitur project dibangun sendiri oleh tiap tim.

Dibangun di atas template [nuxt-ui-templates/dashboard-vue](https://github.com/nuxt-ui-templates/dashboard-vue) (commit `9bc2271`, lisensi MIT, lihat [LICENSE](LICENSE)).

## Kebutuhan

- **Node.js 22.13** atau lebih baru (cek dengan `node -v`)
- **pnpm** (cek dengan `pnpm -v`; pasang dengan `npm install -g pnpm` atau `corepack enable`)
- Editor yang disarankan: VS Code dengan ekstensi **Vue (Official)**

## Menjalankan

```bash
# 1. Pasang dependensi (cukup sekali, atau setiap package.json berubah)
pnpm install

# 2. Salin pengaturan lingkungan
cp .env.example .env

# 3. Terminal pertama: jalankan API tiruan (json-server) di http://localhost:3000
pnpm mock

# 4. Terminal kedua: jalankan aplikasi di http://localhost:5173
pnpm dev
```

Perintah lain:

| Perintah | Kegunaan |
| --- | --- |
| `pnpm lint` | Memeriksa gaya penulisan kode |
| `pnpm typecheck` | Memeriksa tipe berkas TypeScript bawaan template |
| `pnpm build` | Membuat hasil build produksi di folder `dist/` |

## API tiruan (json-server)

`pnpm mock` menjalankan [json-server 0.17.4](https://github.com/typicode/json-server/tree/v0.17.4) dengan data dari `mock/db.json`. Setiap koleksi di berkas itu otomatis menjadi endpoint REST. Alamatnya diawali `/api/v1`, sama dengan BE yang dibangun di kelas backend (`mock/routes.json` yang mengatur awalan ini):

```
GET    /api/v1/machines          daftar mesin
GET    /api/v1/machines/1        detail mesin id 1
GET    /api/v1/machines?q=MC-01  pencarian teks
POST   /api/v1/machines          tambah mesin (body JSON)
PATCH  /api/v1/machines/1        ubah sebagian field
DELETE /api/v1/machines/1        hapus
```

Nama field mengikuti model BE: `camelCase`, dengan `isActive` untuk status aktif (misalnya `{ "code": "MC-01", "name": "Press 01", "line": "Line A", "isActive": true }`).

Perubahan lewat POST, PATCH, dan DELETE langsung tersimpan ke `mock/db.json`. Kembalikan dengan `git checkout mock/db.json` bila datanya berantakan.

Dari kode, panggil API lewat instance Axios di `src/api/client.js`. Awalan `/api/v1` sudah ada di `baseURL`, jadi cukup tulis nama koleksinya:

```js
import client from '../api/client'

const { data } = await client.get('/machines')
// data = [{ id: 1, code: 'MC-01', ... }, ...]
```

> **Catatan untuk P05.** Di versi ini json-server mengembalikan array atau objek apa adanya. BE sungguhan (dan API tiruan di versi project) membungkus setiap respons dalam amplop `{ "data": ..., "meta": ... }`, sehingga daftar mesin ada di `response.data.data`, bukan `response.data`. Versi project sudah menyediakan fungsi di `src/api/` yang membuka amplop itu, jadi halaman tetap menerima datanya langsung.

## Peta folder

```
src/
  api/          pemanggilan API; client.js berisi satu instance Axios
  assets/css/   CSS global (Tailwind CSS v4 + Nuxt UI)
  components/   komponen yang dipakai di banyak halaman
  layouts/      kerangka halaman; default.vue = sidebar + konten
  pages/        setiap berkas menjadi satu rute (routing berbasis berkas)
  App.vue       komponen akar
  main.ts       titik masuk: router, Pinia, Nuxt UI
mock/
  db.json       data API tiruan
  routes.json   awalan /api/v1 agar alamat sama dengan BE
docs/
  referensi-template/  komponen template yang disimpan sebagai bahan acuan
public/         berkas statis (logo, favicon)
```

Beberapa hal yang perlu diketahui:

- **Rute dari berkas.** `src/pages/index.vue` menjadi `/`, `src/pages/machines/index.vue` menjadi `/machines`, dan `src/pages/machines/[code].vue` menjadi `/machines/MC-01`.
- **Layout.** Semua halaman memakai `layouts/default.vue`. Layout lain dipilih dari dalam halaman dengan `definePage({ meta: { layout: 'nama-layout' } })`.
- **Komponen Nuxt UI** (`UButton`, `UTable`, `UForm`, dan lainnya) serta `useToast()` bisa langsung dipakai tanpa `import`. Dokumentasinya ada di [ui.nuxt.com](https://ui.nuxt.com/docs/components).
- **Bahasa.** Berkas bawaan template ditulis dalam TypeScript. Berkas baru ditulis dalam **JavaScript**: `.js` dan `<script setup>` tanpa `lang="ts"`.
- **Pinia** sudah terpasang. Buat store baru di `src/stores/`.

## Vue DevTools

Vue DevTools sudah terpasang sebagai plugin Vite, jadi tidak perlu ekstensi browser. Saat `pnpm dev` berjalan:

- klik tombol kecil mengambang di bagian bawah tengah halaman, atau
- tekan **Alt+Shift+D** (di macOS **Option+Shift+D**).

Dari DevTools, kamu bisa memeriksa komponen dan props, state Pinia, rute aktif, dan timeline event. DevTools tidak ikut ke hasil `pnpm build`.

## Aturan commit

Pesan commit memakai format [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) dengan deskripsi berbahasa Indonesia:

```
<tipe>(<cakupan opsional>): <deskripsi singkat>

feat(machines): tambah halaman daftar mesin
fix(auth): perbaiki redirect setelah login
docs: lengkapi README
chore: pasang json-server 0.17.4
```

Tipe yang umum dipakai: `feat` (fitur baru), `fix` (perbaikan bug), `docs` (dokumentasi), `refactor` (ubah struktur tanpa ubah perilaku), `style` (format kode), `test`, dan `chore` (dependensi atau konfigurasi).

Satu commit berisi satu perubahan utuh. Jangan menggabungkan fitur berbeda dalam satu commit.
