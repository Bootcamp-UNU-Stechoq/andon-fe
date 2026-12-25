# P11 · Deployment ke Vercel

Panduan tim untuk menaruh dashboard di Vercel, menguji hasilnya, dan menyiapkan demo P12.
BE dideploy terpisah oleh tim BE; FE hanya butuh **host BE** (misalnya `https://be-tim1.contoh.id`).

## Cara kerja alamat API

| | REST (`/api/v1/...`) | Socket.IO (`/production`, `/andon`) |
| --- | --- | --- |
| `pnpm dev` | proxy Vite → `API_PROXY_TARGET` (bawaan `http://localhost:3000`) | `VITE_SOCKET_URL` kosong → proxy Vite `/socket.io` |
| `pnpm preview` | proxy yang sama (`apiProxy` di `vite.config.ts`) | sama dengan dev |
| Vercel | rewrite `/api/:path*` di `vercel.json` → host BE | `VITE_SOCKET_URL=https://<host-BE>` (rewrite Vercel tidak meneruskan WebSocket) |

Karena REST selalu relatif, alamat BE tidak tertanam di hasil build dan cookie refresh tetap cookie pihak pertama (domain Vercel).

## Langkah deploy

1. **Ganti placeholder host BE** di `vercel.json`: `https://GANTI-HOST-BE/api/:path*` → `https://<host-BE>/api/:path*`.
   Aturan `/api/:path*` **harus tetap di atas** aturan SPA `/(.*)`; bila terbalik, semua panggilan API dijawab `index.html`.
   Selama placeholder belum diganti, build tetap berhasil tetapi semua panggilan API di Vercel gagal (host tidak ditemukan).
2. Pastikan lokal bersih:
   ```bash
   pnpm install --frozen-lockfile
   pnpm lint && pnpm typecheck && pnpm test && pnpm build
   ```
3. **Audit bundle** (tidak boleh ada rahasia atau alamat lokal di `dist/`):
   ```bash
   ls -lhS dist/assets | head
   grep -l -i -E "secret|password=|DATABASE_URL|localhost:3000" dist/assets/*.js
   ```
   Hasil yang wajar: `export-*.js` (SheetJS) dan `index-*.js` (axios) berisi `password=` dari kode pustaka, dan `login-*.js` berisi `password=` dari `v-model` form. Selain itu harus kosong; khususnya tidak boleh ada `localhost:3000`, `password123`, atau `DATABASE_URL`.
4. Buat proyek di Vercel (Import Git Repository). Framework preset **Vite**, build command `pnpm build`, output `dist`.
5. **Environment Variables** (Production dan Preview): `VITE_SOCKET_URL=https://<host-BE>` (hanya host, tanpa `/api`). Jangan menambah rahasia apa pun: semua `VITE_*` terbaca di browser.
6. Minta tim BE menambahkan domain Vercel ke `CORS_ORIGIN` BE (dibutuhkan Socket.IO; REST lewat rewrite tidak terkena CORS).
7. Deploy. Setelah mengubah env var, **deploy ulang** (nilai `VITE_*` ditanam saat build).
8. Periksa header cache:
   ```bash
   curl -sI https://<domain-vercel>/assets/<berkas>.js | grep -i cache-control   # public, max-age=31536000, immutable
   curl -sI https://<domain-vercel>/ | grep -i cache-control                      # bukan immutable
   ```
   Hanya `/assets/*` (nama berkas ber-hash) yang di-cache setahun; `index.html` tidak, agar deploy baru langsung terpakai.
9. Periksa header keamanan (P12): `curl -sI https://<domain-vercel>/ | grep -i -E "x-content-type|referrer|content-security|permissions"`. Keempatnya diatur di `vercel.json`; `frame-ancestors 'self'` mencegah dashboard ditempel di situs lain.
10. BE di belakang rewrite Vercel **dan** proxy host perlu `TRUST_PROXY=2`. Tanpa itu semua pengguna terbaca dari satu IP dan bisa terkena batas login bersama.
11. Jalankan lembar smoke test di bawah.

Browser hanya menghubungi domain Vercel dan host BE. Ikon dan font ada di hasil build, jadi TV dan tablet tidak butuh akses internet lain.

`vercel link` membuat folder `.vercel/` (ID proyek dan tim); folder itu sudah di `.gitignore`.

## Lembar smoke test (11 langkah)

Isi setiap deploy ke Production. Tulis ✓/✗ dan catatan; satu ✗ di langkah 1–6 = rollback.

| # | Langkah | Hasil yang diharapkan | ✓/✗ | Catatan |
| --- | --- | --- | --- | --- |
| 1 | Buka `https://<domain>/` di jendela penyamaran | Halaman login tampil lewat HTTPS, Console tanpa error merah | | |
| 2 | Buka langsung `https://<domain>/analytics/oee` lalu tekan F5 | Diarahkan ke login lalu kembali ke halaman itu; bukan 404 Vercel (rewrite SPA) | | |
| 3 | Masuk sebagai Supervisor | Beranda tampil; tab Network: `POST /api/v1/auth/login` ke domain Vercel, status 200 | | |
| 4 | Muat ulang halaman setelah login | Tetap masuk (refresh token lewat `/api`, cookie pihak pertama) | | |
| 5 | Masterdata → Mesin | Daftar mesin dari BE tampil, paginasi jalan | | |
| 6 | Work order: buka daftar dan satu detail | Data dan riwayat status tampil | | |
| 7 | Login Operator → Playground: mulai sesi, Shoot, input NG | Ack diterima, output bertambah, antrean kosong; Network → WS ke `VITE_SOCKET_URL` status 101 | | |
| 8 | Buka `/andon/MC-01` di tab lain lalu Shoot dari Playground | Output Andon berubah dalam ±1 detik tanpa muat ulang | | |
| 9 | Analitik → Produktivitas: ubah rentang dan mesin, salin URL ke jendela lain | Filter dan grafik sama di jendela kedua | | |
| 10 | Klik batang → drill-down; unduh PNG dan Excel | Panel samping berhalaman; PNG berlatar putih; Excel berisi angka (bukan teks), nama `<laporan>_<from>_<to>` | | |
| 11 | Keluar, lalu buka `/masterdata/users` sebagai Operator | Kembali ke login setelah keluar; Operator diarahkan ke halaman "tidak berhak" | | |

## Triase saat ada yang gagal

| Gejala | Kemungkinan penyebab | Periksa |
| --- | --- | --- |
| Semua API 404 / HTML di respons JSON | Urutan rewrite terbalik atau placeholder `GANTI-HOST-BE` belum diganti | `vercel.json` |
| API 502/504 | BE mati atau host salah | Buka `https://<host-BE>/health` langsung |
| Login berhasil tetapi F5 keluar lagi | Cookie refresh tidak sampai | Tab Application → Cookies; respons `Set-Cookie` dari `/api/v1/auth/*` |
| Andon/Playground "terputus" terus | `VITE_SOCKET_URL` kosong/salah, atau domain belum di `CORS_ORIGIN` BE | Console: error `connect_error`; env var lalu deploy ulang |
| Halaman lama masih tampil setelah deploy | `index.html` ter-cache | Header `Cache-Control` `/` harus bukan `immutable` |
| Login dijawab 429 padahal baru mencoba | Semua pengguna terbaca dari satu IP | `TRUST_PROXY` di BE |
| 404 saat F5 di subhalaman | Aturan SPA `/(.*)` hilang | `vercel.json` |

Catat di issue tim: waktu, URL, langkah, tangkapan layar Console/Network, dan commit yang sedang ter-deploy.

## Rollback

1. Vercel → Deployments → pilih deploy terakhir yang lolos smoke test → **Promote to Production** (instan, tanpa build ulang).
2. Perbaiki di branch baru, buka merge request, deploy Preview, jalankan smoke test di Preview, baru gabung.
3. Bila penyebabnya env var: ubah, lalu **Redeploy** (rollback tidak mengubah env var).

## Rilis v1.0.0

Setelah smoke test 11/11 di Production:

```bash
git switch main && git pull
git tag -a v1.0.0 -m "Rilis demo P12: dashboard produksi"
git push origin v1.0.0
```

Tulis di catatan rilis: URL Production, commit, host BE, dan hasil smoke test.

## Templat demo P12

| Menit | Bagian | Pembicara | Yang ditunjukkan |
| --- | --- | --- | --- |
| 0–2 | Masalah dan tujuan | | Satu kalimat masalah pabrik, satu kalimat solusi |
| 2–5 | Alur rencana → work order | | Unggah rencana bulanan, bentuk WO, setujui |
| 5–9 | Operator dan Andon realtime | | Playground (Shoot, NG, abnormality) dan layar Andon berubah langsung |
| 9–13 | Analitik | | Filter bersama, drill-down, rincian OEE, ekspor Excel |
| 13–15 | Deploy dan kualitas | | URL Production, smoke test 11/11, tag v1.0.0 |
| 15–20 | Tanya jawab | semua | |

Siapkan cadangan: video rekaman alur (bila jaringan bermasalah), akun demo per peran, dan data seeder yang sudah di-reset sebelum demo.
