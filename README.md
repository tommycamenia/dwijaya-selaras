# Dwijaya Selaras

Website profil PT Dwijaya Selaras dengan halaman responsif untuk Material Handling, Water Technology, profil perusahaan, dan kontak.

## Menjalankan secara lokal

```bash
git clone https://github.com/tommycamenia/dwijaya-selaras.git
cd dwijaya-selaras
```

Buka `index.html` di browser. Website menggunakan HTML, CSS, dan JavaScript tanpa instalasi atau proses build.

Tautan katalog mengarah ke situs resmi Dwijaya Selaras. Tombol kontak menggunakan aplikasi email atau telepon pengunjung. Foto industri di `assets/` adalah ilustrasi.

## Prototipe penjualan suku cadang

Dari bagian **Material Handling** di website utama, pilih **Coba Formulir Suku Cadang**. Isi formulir dengan data contoh, lalu buka dashboard dan pilih nomor RFQ yang baru dibuat. Tetapkan PIC, simpan draf penawaran atau tandai sebagai terkirim, lalu jadwalkan tindak lanjut dan catat keputusan pelanggan. Dashboard juga bisa dibuka langsung dari `demo/index.html`.

Prototipe berisi data fiktif dan menyimpan perubahan di penyimpanan lokal browser yang digunakan untuk demo. Penandaan penawaran terkirim hanya mengubah status pada prototipe.

## Paket GPT Site

Jalankan `node build.mjs` untuk menyalin file website dan prototipe ke `dist/`. Pada GPT Site, website profil berada di `/` dan prototipe di `/demo/`. Konfigurasi hosting tersimpan di `.openai/hosting.json`.
