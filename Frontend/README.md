# AgroForge - Frontend UI/UX Client (PAW2)

Antarmuka Web Modern, Responsif, dan Interaktif untuk Marketplace & Pemesanan Alat Pertanian Modern **AgroForge**, dibangun khusus untuk mengonsumsi RESTful API Express.js & MongoDB (PAW2).

---

## 🌟 Fitur Utama Antarmuka

1. **Autentikasi Pengguna & Role-Based Access Control (RBAC)**:
   - Form Login & Registrasi terintegrasi dengan `POST /auth/register` dan `POST /auth/login`.
   - Penyimpanan Bearer JWT Token ke `localStorage` (`agroforge_token`).
   - Setiap request yang memerlukan login menyertakan header `Authorization: Bearer <token>`.
   - Tombol **"Quick Demo Login"** di bilah atas (Top Bar) untuk login 1-klik sebagai:
     - 🛡️ **Admin**: `admin@agroforge.com` / `admin2024`
     - 🚜 **Penjual**: `seller@agroforge.com` / `seller2024`
     - 🌾 **Pembeli**: `marcus@tillmanfarm.com` / `farm2024`
   - Pengalihan otomatis sesuai role pengguna (Admin/Penjual diarahkan ke Dashboard Manajemen, Pembeli ke Katalog).

2. **Katalog Produk Pertanian**:
   - Menampilkan seluruh produk via `GET /products`.
   - Pencarian cerdas *real-time* (nama produk, brand, SKU, atau kategori).
   - Filter kategori pills (Traktor & Mesin, Peralatan Panen, Sistem Irigasi, Pengolahan Tanah, Penyemprot & Perlindungan).
   - Filter ketersediaan stok (`in_stock`, `low_stock`, `out_of_stock`).
   - Pengurutan harga (termurah, termahal, rating tertinggi, nama A-Z).
   - Modal detail produk interaktif lengkap dengan tabel spesifikasi teknis mesin dan tagar.

3. **Keranjang Belanja & Alur Pemesanan (Checkout)**:
   - Drawer slide-over keranjang belanja dengan pengatur kuantitas item (+ / -) dan hitung otomatis subtotal.
   - Modal checkout terhubung langsung dengan `POST /orders`, lengkap dengan form data alamat kirim dan pilihan metode pembayaran.
   - Pengosongan keranjang otomatis dan pengalihan ke halaman riwayat pesanan setelah checkout berhasil.

4. **Riwayat Pesanan**:
   - Menampilkan daftar transaksi via `GET /orders`.
   - Status logistik interaktif: `processing`, `confirmed`, `shipped`, `out_for_delivery`, `delivered`.
   - Informasi nomor resi kargo dan estimasi tanggal tiba unit.

5. **Layanan Bantuan & Tiket Komplain**:
   - Formulir pengiriman keluhan purna jual terhubung ke `POST /admin/complaints`.
   - Riwayat tiket komplain yang baru diajukan dan kontak hotline darurat mesin.

6. **Dashboard Pengelola (Admin & Penjual Hub)**:
   - Dibatasi hanya untuk role `admin` dan `penjual`.
   - Kartu KPI & Metrik Telemetri Server (`GET /admin/stats`): Total Produk, Total Pesanan, Komplain Pending, Pengguna Aktif, CPU, RAM, & Uptime.
   - **Tabel Manajemen Produk (CRUD)**:
     - Tambah Produk Baru (`POST /products`).
     - Edit Data & Stok Produk (`PUT /products/:id`).
     - Hapus Produk dari Katalog (`DELETE /products/:id`).
   - **Tabel Pesanan Masuk**: Update status pesanan secara langsung via dropdown (`PUT /orders/:id/status`).
   - **Tabel Tiket Komplain**: Menandai komplain terselesaikan via tombol aksi (`PUT /admin/complaints/:id/resolve`).
   - **Tabel Mitra Penjual**: Daftar mitra terverifikasi dari `GET /admin/sellers`.

7. **Konfigurasi Host Backend**:
   - Dilengkapi modal konfigurasi alamat API (`http://localhost:5000` secara default) dengan tombol uji koneksi ping (`GET /`) langsung dari peramban.

---

## 🚀 Cara Menjalankan Frontend

Antarmuka ini dirancang menggunakan **HTML5, Tailwind CSS (CDN), Lucide Icons, dan Modular ES6+ JavaScript**. Tidak memerlukan proses `npm install` atau compile yang rumit, sehingga bebas dari kendala izin *PowerShell script execution policy*.

### Cara 1: Menggunakan VS Code Live Server (Direkomendasikan)
1. Buka folder proyek di Visual Studio Code.
2. Klik kanan file `Frontend/index.html`.
3. Pilih **"Open with Live Server"** (atau akses `http://127.0.0.1:5500/Frontend/index.html`).

### Cara 2: Membuka Langsung di Browser
1. Masuk ke folder `Frontend/`.
2. Klik ganda file `index.html` untuk langsung membukanya di browser Google Chrome / Edge / Firefox.

---

## 🔗 Struktur Berkas Frontend

```text
Frontend/
├── index.html          # Halaman utama aplikasi (Single Page Application UI)
├── css/
│   └── styles.css      # Kustom styling, animasi, scrollbar, dan toast
├── js/
│   ├── api.js          # API Service Layer & Header Authorization JWT
│   ├── auth.js         # Auth Manager, Sesi, dan Akun Demo
│   └── app.js          # Controller Utama UI/UX, Event Listener, & CRUD Logic
└── README.md           # Panduan penggunaan & dokumentasi fitur
```
