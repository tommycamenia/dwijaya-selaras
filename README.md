# Dwijaya Selaras

Website PT Dwijaya Selaras dengan halaman responsif untuk Material Handling, Water Technology, profil perusahaan, dan kontak.

## Menjalankan secara lokal

```bash
git clone https://github.com/tommycamenia/dwijaya-selaras.git
cd dwijaya-selaras
node build.mjs
```

Buka `dist/index.html` di browser. Build memerlukan Node.js dan menggunakan pustaka bawaan saja.

Navigasi produk, peralatan, galeri, klien, dan profil memakai halaman internal. Tautan PDF katalog bersumber dari situs resmi Dwijaya Selaras. Logo dan foto dokumentasi perusahaan berada di `assets/official/`. Gambar latar industri di `assets/` adalah ilustrasi.

## WhatsApp bisnis

Isi `whatsappNumber` di `contact-config.js` dengan nomor WhatsApp bisnis dalam format internasional tanpa tanda `+`. Pesan pembuka dapat diatur lewat `whatsappMessage`. Jalankan `node build.mjs` kembali untuk menampilkan tombol di halaman Kontak dan tombol mengambang. Selama nomor kosong, pengunjung dapat menggunakan telepon atau email.

## Prototipe penjualan suku cadang

Buka **Material Handling → Suku Cadang** dan pilih **Coba Formulir Suku Cadang**. Isi formulir di tab baru dengan data contoh, lalu buka dashboard dan pilih nomor RFQ yang baru dibuat. Tetapkan PIC, simpan draf penawaran atau tandai sebagai terkirim, lalu jadwalkan tindak lanjut dan catat keputusan pelanggan. Dashboard juga bisa dibuka langsung dari `dist/demo/index.html`.

Prototipe berisi data fiktif dan menyimpan perubahan di penyimpanan lokal browser yang digunakan untuk demo. Penandaan penawaran terkirim hanya mengubah status pada prototipe.

## Paket GPT Site

Jalankan `node build.mjs` untuk membuat halaman internal dan menyalin aset serta prototipe ke `dist/`. Pada GPT Site, beranda berada di `/` dan prototipe di `/demo/`. Konfigurasi hosting tersimpan di `.openai/hosting.json`.
