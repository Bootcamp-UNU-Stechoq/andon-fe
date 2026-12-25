# Catatan P12 · Kelas Produksi

Penyempurnaan dari P05–P11 tanpa mengubah kontrak lama. Endpoint barunya ada di [KONTRAK-API bagian 12](KONTRAK-API.md#12-kelas-produksi-be-p12), alasannya di [KEPUTUSAN #83–107](KEPUTUSAN.md). Butuh BE branch `feat/p12-production-grade` (termasuk migrasinya) atau `pnpm mock`.

## Yang berubah untuk pengguna

| Peran | Baru |
| --- | --- |
| Semua | Beranda sesuai peran, pencarian cepat (`Ctrl`/`⌘` `K`), ganti kata sandi, tampilan ponsel, banner saat offline, halaman 404 |
| Operator | Halaman sendiri `/operator`: pekerjaan per mesin, lanjutkan shift, riwayat shift sendiri, ganti kata sandi dan keluar dari tablet; layar tidak padam, getar saat Shoot |
| Supervisor | Papan seluruh mesin yang bisa disaring per keadaan, daftar "Perlu tindakan" dari lonceng di semua halaman, unggah rencana bertahap dengan templat, toast saat mesin berhenti, setujui banyak WO, akhiri paksa shift yang lupa ditutup |
| Admin | Riwayat perubahan masterdata dan pengguna |
| Display | Papan TV `/andon/semua` |

## Kasus uji manual

| No | Langkah | Harapan |
| --- | --- | --- |
| 1 | Masuk sebagai tiap peran | Beranda dan menu sesuai izin; Display langsung ke papan mesin |
| 2 | Mulai abnormality di Playground, Supervisor membuka halaman lain | Toast "MC-01 berhenti: …" dan mesin muncul di "Perlu tindakan" |
| 3 | Biarkan shift terbuka lalu akhiri paksa dari Beranda tanpa mengubah jam | WO Selesai; riwayat WO menulis alasannya |
| 4 | Centang beberapa WO menunggu, setujui | Semua Disetujui; lencana menu berkurang |
| 5 | Ubah nama item, buka Riwayat perubahan | Nilai lama → baru, pelaku, dan jam |
| 6 | Ganti kata sandi; salah di kata sandi lama | Pesan di field, tidak ter-logout |
| 7 | Salah kata sandi 10 kali (BE sungguhan) | Hitung mundur, tombol Masuk terkunci |
| 8 | Matikan jaringan saat dashboard terbuka | Banner offline; angka terakhir tetap tampil |
| 9 | Admin menonaktifkan akun Display saat TV menyala | Layar kembali ke login |
| 10 | Buka semua halaman di lebar 390 px, mode terang dan gelap | Tidak ada geser horizontal; teks terbaca |
| 11 | `pnpm build && pnpm preview`, buka tab Network | Tidak ada permintaan ke domain lain |
| 12 | `Ctrl`/`⌘` `K`, ketik nomor WO, Enter | Detail WO terbuka |
| 13 | Nonaktifkan mesin dari menu titik tiga | Diminta konfirmasi; bila mesin masih dipakai, modal tetap terbuka dengan pesan BE |
| 14 | Unduh templat, isi satu baris salah, unggah | Tab "Bermasalah" terbuka, Simpan terkunci sampai berkas diperbaiki |
| 15 | Atur filter di laporan OEE, pindah ke tab Downtime | Filter ikut terbawa |
| 16 | Operator masuk, tekan "Pilih" pada satu WO | Playground terbuka dengan WO itu terpilih |
| 17 | Putuskan koneksi (`?debug=1`), Shoot dua kali, tekan Kembali | Kartu mesin menulis "2 catatan belum terkirim"; hilang setelah shift dilanjutkan |
| 18 | Finish shift, tekan Kembali | Shift itu paling atas di "Riwayat shift saya" |

## Batas yang diketahui

- Setelah ganti kata sandi, perangkat lain masih bisa memanggil API sampai access token-nya habis (bawaan BE 15 menit).
- OEE di menit-menit pertama shift bisa di atas 100% karena performance tidak dibatasi (KEPUTUSAN #78).
- Riwayat perubahan mencakup masterdata, pengguna, dan kata sandi. Riwayat WO ada di detail WO.
