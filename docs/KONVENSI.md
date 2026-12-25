# Konvensi Kode dan Alur Kerja

Aturan bersama agar kode kedua tim mudah dibaca, ditinjau, dan digabung.

## 1. Bahasa

| Apa | Bahasa | Contoh |
| --- | --- | --- |
| Nama berkas, fungsi, variabel, komponen | Inggris | `useCrudList`, `shiftDurationMinutes`, `StatusBadge.vue` |
| Teks antarmuka (label, pesan, toast) | Indonesia | "Tambah shift", "Server tidak dapat dihubungi" |
| Komentar kode | Indonesia | `// Shift lintas tengah malam selesai keesokan harinya` |
| Pesan commit (deskripsi) | Indonesia | `feat(machines): tambah halaman daftar mesin` |

- **Berkas baru ditulis dalam JavaScript**: `.js` dan `<script setup>` tanpa `lang="ts"`. Berkas TypeScript bawaan template dibiarkan apa adanya.
- **Komentar menjelaskan alasan**, bukan mengulang kode.
  - Kurang tepat: `// set loading true`
  - Tepat: `// Respons lama diabaikan agar hasil pencarian tidak tertimpa`

## 2. Penamaan

| Jenis | Aturan | Contoh |
| --- | --- | --- |
| Komponen | PascalCase, minimal dua kata bila memungkinkan | `KpiCard.vue`, `MachineForm.vue` |
| Halaman | huruf kecil, sesuai URL | `pages/masterdata/items.vue` → `/masterdata/items` |
| Parameter URL | kurung siku | `pages/andon/[machine].vue` → `/andon/MC-01` |
| Composable | diawali `use` | `useCrudList.js` |
| Store Pinia | berkas kata benda, fungsi `use…Store` | `stores/auth.js` → `useAuthStore` |
| Berkas API | nama koleksi (jamak) | `api/items.js`, `api/machines.js` |
| Konstanta | UPPER_SNAKE_CASE | `STALE_AFTER_MS` |

## 3. Struktur

Setiap lapisan punya satu tugas:

```
pages/        merangkai komponen; sedikit logika
components/   tampilan yang dipakai ulang
composables/  logika yang dipakai ulang (useCrudList, useSocket, …)
stores/       state global (Pinia): hanya yang benar-benar dibagi antarhalaman
api/          SEMUA pemanggilan REST + penyesuaian bentuk data dari BE
realtime/     koneksi Socket.IO (satu per namespace)
config/       data statis: menu, izin, peta status
utils/        fungsi murni tanpa Vue: tanggal, format, ekspor
```

- **Halaman tidak memanggil `client.get()` langsung.** Buat fungsi di `api/<entitas>.js`, sehingga bila kontrak BE berubah cukup satu berkas yang diubah. Fungsi itu juga membuka amplop `{ data, meta }`.
- **Halaman tidak memanggil `io()` langsung.** Pakai `useSocket('/namespace')`, yang mengambil koneksi dari `realtime/socket.js`.
- **Masterdata baru:** salin pola `pages/masterdata/shifts.vue` + `api/shifts.js`. Daftar memakai `useCrudList`.
- **Halaman ber-sidebar** memakai `UDashboardPanel` + `PageNavbar`; aksi halaman di slot bawaan `PageNavbar`, tab di `UDashboardToolbar`, filter di awal isi halaman.
- **Pakai komponen bersama** sebelum membuat yang baru: `LoadError` (gagal memuat), `UEmpty` (kosong), `ListFooter` (paginasi), `DatePicker`/`TimePicker`/`MonthPicker` (bukan `type="date"`), `useConfirm()` (konfirmasi).
- **Tombol modal** di slot `#footer` dengan `:ui="{ footer: 'justify-end' }"`: Batal (`outline`, netral) lalu aksi utama.
- **Hak akses memakai izin, bukan peran.** Halaman diatur di `definePage({ meta: { permission: 'masterdata:read' } })`; tombol diperiksa dengan `auth.can('masterdata:write')`. Tambahkan juga menunya di `config/menu.js` dengan izin yang sama. Jangan pernah menulis `if (auth.role === 'Admin')`.

## 4. Aturan kode

1. **Composition API dengan `<script setup>`.** Jangan pakai Options API (`data()`, `methods`).
2. **Tiga keadaan untuk setiap pemanggilan API**: memuat, gagal (pesan yang bisa dipahami + tombol coba lagi bila perlu), dan berhasil (termasuk keadaan kosong). Matikan `loading` di `finally`:
   ```js
   loading.value = true
   try {
     const result = await itemsApi.list(params)
     rows.value = result.rows
   } catch (err) {
     error.value = err // ApiError { status, code, message, details, fieldErrors }
   } finally {
     loading.value = false
   }
   ```
3. **Logika bercabang pada `error.code`, tidak pernah pada teks pesan.** Teks pesan bisa berubah kapan saja; kode error adalah bagian kontrak:
   ```js
   if (err.code === 'SHIFT_NAME_TAKEN') { ... }          // benar
   if (err.message.includes('sudah dipakai')) { ... }    // SALAH
   ```
4. **Jangan mengubah data asli.** Pakai `toSorted()`, `map()`, spread (`[...arr]`, `{ ...obj }`), atau `structuredClone()` untuk objek biasa (bukan objek reaktif).
5. **Angka nol harus tampil sebagai 0.** Pakai `??` untuk nilai bawaan, bukan `||`:
   ```js
   const output = data.output ?? '-'   // 0 tetap 0
   const output = data.output || '-'   // SALAH: 0 menjadi '-'
   ```
   Fungsi di `utils/format.js` sudah menangani ini.
6. **KPI dan rasio tidak dihitung ulang di klien.** BE yang menghitung; FE hanya memformat. Rasio dari BE berupa pecahan (0,981), tampilkan dengan `formatPercent()`.
7. **Status tidak dibedakan hanya dengan warna.** Selalu sertakan teks atau ikon (lihat `StatusBadge.vue`).
8. **Kelas Tailwind ditulis lengkap.** Jangan menyusun `` `bg-${color}-500` ``: Tailwind tidak akan membuat CSS-nya. Simpan kelas lengkap di peta seperti `config/machineStatus.js`.
9. **Waktu dari API selalu UTC.** Tampilkan dengan `formatWib()` dari `utils/date.js`.
10. **Jangan tinggalkan `console.log`.** Pakai Vue DevTools untuk memeriksa state.
11. **Jangan memakai `v-html` dengan data dari pengguna atau API.** Token login disimpan di `localStorage`, jadi celah XSS bisa membocorkan token.
12. **Sebelum push**, jalankan `pnpm lint`, `pnpm build`, `pnpm typecheck`, dan `pnpm test`. CI menjalankan hal yang sama.

## 5. Git

### Branch

- `main` **dilindungi**: tidak boleh push langsung. Semua perubahan lewat merge request.
- Nama branch memakai format `<jenis>/<deskripsi-singkat>`:

| Awalan | Untuk | Contoh |
| --- | --- | --- |
| `feat/` | fitur baru | `feat/masterdata-items` |
| `fix/` | perbaikan bug | `fix/shift-overnight-duration` |
| `docs/` | dokumentasi | `docs/readme-setup` |
| `refactor/` | merapikan tanpa mengubah perilaku | `refactor/crud-list` |
| `chore/` | dependensi atau konfigurasi | `chore/update-nuxt-ui` |

### Commit

Format [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), deskripsi dalam bahasa Indonesia, huruf kecil, tanpa titik di akhir:

```
<tipe>(<cakupan>): <deskripsi>

feat(items): tambah form ubah item
fix(auth): perbaiki redirect setelah token kedaluwarsa
docs: jelaskan cara menjalankan mock
chore: pasang json-server 0.17.4
```

- Tipe yang dipakai: `feat`, `fix`, `docs`, `refactor`, `style`, `test`, `chore`, `ci`.
- **Satu commit untuk satu perubahan utuh.** Jangan menggabungkan dua fitur, dan jangan memecah satu fitur menjadi commit yang tidak bisa berjalan.

### Alur merge request

```bash
# 1. Mulai dari main terbaru
git checkout main
git pull

# 2. Buat branch
git checkout -b feat/masterdata-items

# 3. Kerjakan, lalu commit
git add .
git commit -m "feat(items): tambah halaman daftar item"

# 4. Sebelum minta review: susul main terbaru dengan rebase
git fetch
git rebase origin/main
#    Bila ada konflik: perbaiki berkasnya, lalu
#    git add <berkas> && git rebase --continue

# 5. Push branch (pakai --force-with-lease setelah rebase)
git push -u origin feat/masterdata-items --force-with-lease

# 6. Buka merge request ke main di git.stechoq.com
```

- Judul MR memakai format yang sama dengan commit.
- Deskripsi MR menyebutkan **apa** yang berubah, **cara menguji**, dan tangkapan layar bila ada perubahan tampilan.
- MR digabung setelah CI hijau dan minimal satu peninjau menyetujui.
