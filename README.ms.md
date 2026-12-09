# Portal ERP OptiMind

[English](README.md) · [简体中文](README.zh-CN.md) · **Bahasa Melayu**

OptiMind ialah Projek Tahun Akhir (FYP) yang menyatukan perolehan, pemenuhan pesanan pembekal, kewangan dan pengurusan bajet jabatan dalam satu aplikasi web. Sistem ini menjejaki pembelian daripada permohonan dan kelulusan hingga penghantaran, penginvoisan dan pembayaran.

[Panduan mula pantas](#panduan-mula-pantas) · [Integrasi pilihan](#integrasi-pilihan) · [Dokumentasi projek](#dokumentasi-projek) · [Muat turun ZIP](https://github.com/MoeyChingWei/OptimindERP_System_Public/archive/refs/heads/main.zip)

## Fungsi utama

- **Perolehan dan pemenuhan pesanan** — Cipta dan luluskan permohonan serta pesanan pembelian. Jejaki penghantaran, penerimaan barangan (GRN), perbezaan, inventori dan stok yang dikhaskan.
- **Kewangan dan bajet** — Semak invois, proses bayaran, urus peraturan cukai serta pantau peruntukan, perbelanjaan dan amaun yang dikhaskan. Jabatan boleh memohon pelarasan bajet dan melihat rekod perbelanjaan.
- **Pembantu AI** — Gunakan sembang penstriman dan ejen untuk perolehan, analitik, kelulusan, pembekal dan dokumen. Aktifkan analisis imej dan ramalan bajet AI jika diperlukan.
- **Pentadbiran dan laporan** — Urus pengguna, peranan dan jabatan, semak log audit dan notifikasi dalam aplikasi, serta eksport PDF, Excel, CSV atau JSON.

## Panduan mula pantas

### 1. Pasang kebergantungan

Gunakan Node.js 24 LTS, npm 10+, PostgreSQL 14+ dan Git. Node.js 20.19+ atau 22.12+ turut memenuhi keperluan minimum.

```sh
git clone https://github.com/MoeyChingWei/OptimindERP_System_Public.git
cd OptimindERP_System_Public
npm --prefix backend ci
npm --prefix client ci
```

Pemasangan memuat turun pelayar untuk penjanaan PDF. Jika muat turun disekat, tetapkan `PUPPETEER_EXECUTABLE_PATH` kepada laluan penuh fail boleh laku Chrome sebelum memasang kebergantungan dan memulakan pelayan.

### 2. Cipta pangkalan data dan salin konfigurasi

Jalankan PostgreSQL dan cipta pangkalan data kosong bernama `optimind_erp` melalui pgAdmin atau `psql`. Jalankan arahan berikut dari direktori akar repositori.

**Windows PowerShell**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item client/.env.example client/.env
```

**macOS dan Linux**

```sh
cp backend/.env.example backend/.env
cp client/.env.example client/.env
```

Dalam `backend/.env`, gantikan contoh berikut dengan butiran pangkalan data dan akaun pentadbir anda sendiri.

```dotenv
DATABASE_URL="postgresql://postgres:<db-password>@localhost:5432/optimind_erp?schema=public"
SUPER_ADMIN_EMAIL="admin@example.com"
SUPER_ADMIN_PASSWORD="<your-admin-password>"
SUPER_ADMIN_NAME="Super Admin"
```

Fungsi teras ERP boleh berjalan apabila butiran akses AI, Google dan e-mel dibiarkan sebagai `""`. Simpan kunci peribadi dan kata laluan dalam `backend/.env`. Git mengabaikan kedua-dua fail `.env` setempat.

### 3. Sediakan pangkalan data dan akaun pentadbir

Jalankan arahan ini pada **pangkalan data baharu yang kosong** untuk menjana Prisma Client, mencipta jadual dan menyediakan akaun pentadbir.

```sh
cd backend
npm run prisma:generate
npx prisma db push
npm run admin:create
cd ..
```

### 4. Jalankan aplikasi

Buka dua terminal pada direktori akar repositori dan jalankan satu arahan dalam setiap terminal.

```sh
npm --prefix backend run dev
```

```sh
npm --prefix client start
```

Buka [localhost:3000](http://localhost:3000) dan log masuk dengan e-mel serta kata laluan pentadbir anda. Pelayan menggunakan port `4000`. Cipta pengguna dan tetapkan peranan di bahagian pentadbiran untuk mencuba aliran kerja berbilang peserta.

**Bahasa aplikasi.** Selepas log masuk, klik ikon glob di penjuru kanan atas dan pilih English, 简体中文 atau Bahasa Malaysia. Aplikasi menyimpan pilihan anda.

## Integrasi pilihan

Isi butiran akses bagi perkhidmatan yang diperlukan dalam `backend/.env`, kecuali jika `client/.env` dinyatakan. Laluan relatif fail kelayakan bermula dari `backend/`, contohnya `secrets/google-oauth-client.json`. Mulakan semula pelayan pembangunan yang terlibat selepas konfigurasi diubah.

| Fungsi | Konfigurasi |
| --- | --- |
| Sembang dan ejen DeepSeek | Isi `DEEPSEEK_API_KEY` dalam `backend/.env`. Tetapkan `DEEPSEEK_MODEL` jika perlu. |
| Penyesuai Claude | Isi `CLAUDE_API_KEY` dalam `backend/.env` jika anda menggunakan penyesuai ini. |
| Analisis imej OpenAI | Tetapkan `VISION_PROVIDER=openai` dan isi `OPENAI_API_KEY`. Pilih model yang tersedia melalui `VISION_MODEL`. |
| Google Cloud Vision | Tetapkan `VISION_PROVIDER=google`. Isi `GOOGLE_VISION_API_KEY` atau tetapkan laluan JSON akaun perkhidmatan dalam `GOOGLE_APPLICATION_CREDENTIALS`. |
| Label Gmail | Aktifkan Gmail API. Simpan JSON klien OAuth dalam `backend/secrets/`, tetapkan laluannya melalui `GOOGLE_OAUTH_CLIENT_FILE` dan daftarkan `http://localhost:4000/api/gmail/oauth/callback` sebagai URI ubah hala. Sambungkan Gmail dalam tetapan aplikasi. |
| reCAPTCHA v2 | Isi kunci laman awam `REACT_APP_RECAPTCHA_SITE_KEY` dalam `client/.env` dan `RECAPTCHA_SECRET` yang sepadan dalam `backend/.env` untuk pemulihan kata laluan. |
| E-mel SMTP | Tetapkan `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` dan `SMTP_FROM` dalam `backend/.env`. |

Rujuk [templat pelayan](backend/.env.example) dan [templat klien](client/.env.example) untuk nama medan yang tepat. Simpan JSON OAuth dan token dalam `backend/secrets/`, yang diabaikan oleh Git.

## Bina dan uji

```sh
npm --prefix client run build
npm --prefix client test
npm --prefix backend test
```

Ujian pelayan memerlukan pangkalan data PostgreSQL yang berasingan. Halakan `DATABASE_URL` buat sementara waktu ke pangkalan data ujian yang kosong dan jalankan `npx prisma db push` dari `backend/`. Pulihkan nilai `DATABASE_URL` untuk pembangunan, kemudian tetapkan `TEST_DATABASE_URL` dalam `backend/.env`. Lihat [templat pangkalan data ujian](backend/.env.test.example).

## Dokumentasi projek

Bahagian klien menggunakan React, TypeScript, Ant Design dan Webpack. API Express menggunakan Prisma dan PostgreSQL. Terjemahan antara muka diurus melalui i18next.

- [Indeks dokumentasi](DOCS-INDEX.md)
- [Rajah sistem](Diagram/README.md)
- [Panduan ejen AI](docs/03-features/ai-agents/MULTI_AGENT_SYSTEM.md)
- [Panduan bahasa](docs/03-features/i18n/i18n-usage-guide.md)

Repositori ini disediakan untuk penilaian FYP dan pembangunan setempat. Semak pengesahan dan kawalan pentadbiran sebelum menggunakannya dalam persekitaran yang dikongsi.

## Lesen

Projek ini belum mempunyai lesen sumber terbuka yang berasingan. Hubungi pemilik projek sebelum mengedarkan semula karya ini atau menggunakannya bagi tujuan komersial.
