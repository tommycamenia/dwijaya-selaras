# Dwijaya Selaras

Website PT Dwijaya Selaras dengan halaman responsif untuk Material Handling, Water Technology, profil perusahaan, dan kontak.

## Menjalankan secara lokal

```bash
git clone https://github.com/tommycamenia/dwijaya-selaras.git
cd dwijaya-selaras
node build.mjs
```

Build memerlukan Node.js dan menggunakan pustaka bawaan saja. Untuk membuka website secara lokal, sajikan `dist/` lewat server HTTP, misalnya `python -m http.server 8000 --directory dist`, lalu buka `http://localhost:8000/`.

Navigasi produk, peralatan, galeri, klien, dan profil memakai halaman internal. Tautan PDF katalog bersumber dari situs resmi Dwijaya Selaras. Logo dan foto dokumentasi perusahaan berada di `assets/official/`. Gambar latar industri di `assets/` adalah ilustrasi.

## Bahasa

Gunakan pemilih **ID / EN** untuk membuka halaman yang sama dalam bahasa lain. Halaman Indonesia memakai alamat yang sudah ada dan halaman Inggris berada di `/en/`. Teks Inggris untuk halaman statis dikelola di `english-copy.mjs`. Kedua versi memakai PDF katalog yang sama.

## WhatsApp bisnis

Isi `whatsappNumber` di `contact-config.js` dengan nomor WhatsApp bisnis dalam format internasional tanpa tanda `+`. Atur pesan pembuka Indonesia dan Inggris lewat `whatsappMessage` dan `whatsappMessageEn`. Jalankan `node build.mjs` kembali untuk menampilkan tombol di halaman Kontak dan tombol mengambang. Selama nomor kosong, pengunjung dapat menggunakan telepon atau email.

## GitHub Pages

GitHub Actions menjalankan `node build.mjs` dan menerbitkan direktori `dist/` setiap ada push ke `main`. Pengaturan Pages menggunakan **GitHub Actions** sebagai sumber penerbitan.

## Alamat lama dan peluncuran domain

Build menyediakan halaman pengalihan HTML untuk 15 alamat utama situs lama, misalnya `/contact-us/` ke `/kontak.html`. Ini adalah pengalihan di sisi halaman, bukan HTTP 301; perilaku alamat tanpa garis miring dan pengindeksan bergantung pada hosting. Uji setiap alamat lama pada domain tujuan sebelum perpindahan. Alamat detail peralatan, artikel, dan berkas `/_files/` belum dipetakan. PDF katalog masih menggunakan alamat situs lama: pertahankan akses ke berkas tersebut atau siapkan salinan yang diizinkan dan perbarui tautan sebelum situs lama dinonaktifkan.

## Dashboard sales

Formulir kontak dan formulir suku cadang (`/sales/rfq.html`) mengirim permintaan ke API GPT Site dan menampilkan nomor referensi setelah penyimpanan berhasil. Dashboard tersedia pada `/sales/dashboard.html` di GPT Site, dengan akses awal terbatas ke akun ChatGPT `tommy@camenia.com`. Data disimpan bersama dalam D1; halaman GitHub Pages memakai API GPT Site yang sama. Daftar menampilkan hingga 200 permintaan terbaru dan 20 aktivitas terbaru per permintaan. Nomor WhatsApp masih kosong sampai dikonfirmasi.

Dashboard mencatat PIC, status, penawaran, jadwal dan hasil tindak lanjut, keputusan pelanggan, serta riwayat pembaruan. Status penawaran **ditandai terkirim** hanya mencatat status; penawaran harus dikirim kepada pelanggan melalui saluran lain. Tombol arsip mengeluarkan permintaan dari daftar aktif tanpa menghapus data dari database.

Situs GPT dibangun sebagai Worker: jalankan `node scripts/prepare-sales-public.mjs`, lalu `node scripts/run-framework.mjs build`. Konfigurasi database tercantum di `.openai/hosting.json`, dan migrasi berada di `drizzle/`. Untuk GitHub Pages, `node build.mjs` tetap menghasilkan situs statis di `dist/`. Alamat asal untuk pengiriman formulir dibatasi di `sales/http.mjs`; perbarui daftar sebelum memakai domain baru.

## Ruang kerja Material Handling

Buka **Dashboard Sales → Buka ruang kerja Material Handling** pada hosting GPT Sites. API internal memakai akses owner yang sama dengan Dashboard Sales. Migrasi `0003_material_handling.sql` menambahkan data operasional pada binding D1 yang sudah ada.

1. Daftarkan SKU dan pemasok. Catat barang masuk dengan referensi gudang.
2. Di Dashboard Sales, tandai penawaran RFQ suku cadang sebagai terkirim dan diterima pelanggan. Buat pesanan untuk SKU yang sesuai dari ruang kerja Material Handling.
3. Reservasi stok. Buat PO untuk kekurangan barang, catat setiap penerimaan, lalu reservasi dan kirim barang yang tersedia.
4. Terbitkan tagihan setelah seluruh barang dikirim. Catat pembayaran dan lihat sisa piutang serta laporan bulanan.

Versi awal mencakup satu gudang dan satu SKU per RFQ. Laporan pimpinan menggunakan periode WIB untuk pesanan, tagihan, dan pembayaran. Stok serta piutang menunjukkan posisi terkini. Jalankan `node --test sales/sales.test.mjs ops/workspace.test.mjs` untuk menguji alur dengan SQLite lokal.

