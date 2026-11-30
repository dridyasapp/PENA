# ESG Rating Analyzer

Aplikasi web untuk menganalisa laporan rating **Sustainalytics ESG Risk Rating** dan **MSCI ESG Rating**, membandingkannya antar tahun, memproyeksikan rating berikutnya dari Sustainability Report (SR) terbaru, lalu mengunduh laporan lengkap dalam Excel.

Versi ini **offline**: tanpa AI, tanpa server, dan tanpa build. Semua PDF diproses di browser dan tidak dikirim ke mana pun.

## Fitur

- **Upload sekaligus.** Seret semua PDF sekaligus. Jenis dokumen (Sustainalytics, MSCI, SR, metodologi) dan tahunnya dideteksi otomatis, dan file duplikat diabaikan.
- **Tab Sustainalytics:**
  - Tren risk score dengan pita kategori, garis target KPI, dan penanda peristiwa.
  - Tabel 11+ MEI beserta seluruh indikator management (skor, bobot, alasan dari laporan).
  - Sinyal dari SR terbaru dan proyeksi rating berikutnya.
  - Kolom simulasi: ubah skor indikator untuk melihat dampaknya ke risk score.
- **Tab MSCI:**
  - Tren IAS per rating action dengan pita huruf AAA–CCC, ditambah titik indikasi dari WAKIS terbaru.
  - Riwayat rating action sejak tahun pertama yang tercatat di laporan, ringkasan rating action, dan kontroversi (otomatis jadi penanda di grafik).
  - Cek "huruf vs hitungan IAS", termasuk aturan buffer ±0.1, untuk menandai WAKIS/IAS yang belum update.
  - Tabel key issue dengan label membaik/menurun dan simulasi.
- **Tab Gap dan rekomendasi:** prioritas perbaikan (Tinggi, Quick win, Sedang, Rendah), potensi dampak ke risk score, dan rekomendasi. Ada juga akurasi proyeksi setelah rating resmi keluar.
- **Target KPI dan penanda peristiwa:** tahun bertambah otomatis mengikuti data.
- **Download Excel:**
  - Sheet: Ringkasan, Sustainalytics (dengan rumus), Indikator Sustainalytics, MSCI, Gap dan rekomendasi, Akurasi proyeksi, Target dan peristiwa, serta Dokumen.
- **File proyek (.json)** untuk berbagi data dengan tim atau pindah komputer.

## Cara menjalankan

### Di komputer sendiri

Butuh Python 3 (biasanya sudah terpasang).

- **Windows:** klik ganda `start.bat`.
- **Mac/Linux:** jalankan `./start.sh`.

Setelah itu buka `http://localhost:8000`.

> Jangan membuka `index.html` dengan klik ganda. Browser memblokir modul JavaScript dari `file://`, jadi aplikasinya harus dibuka lewat server lokal di atas.

### Di GitHub Pages

1. Buat repo baru (boleh public), lalu upload semua isi folder ini.
2. Buka **Settings → Pages**, lalu di **Source** pilih **GitHub Actions**.
3. Workflow `Terbitkan ke GitHub Pages` akan berjalan setiap ada push ke `main`, dan alamat aplikasinya muncul di tab Actions.

Repo public aman dipakai karena:

- `.gitignore` menolak semua file `*.pdf`, `*.xlsx`, `.env`, dan file proyek.
- Tidak ada API key di repo ini.
- Data proyek hanya tersimpan di browser masing-masing pengguna.

## Alur pemakaian tiap tahun

1. **Upload laporan rating terbaru** dan **SR terbaru**. Laporan Sustainalytics juga memuat angka ringkas tahun sebelumnya, yang otomatis masuk ke tren.
2. Cek angkanya di **Dokumen → Cek hasil ekstraksi**. Semua angka bisa diedit.
3. Isi **target KPI** per tahun.
4. Tinjau tab **Sustainalytics** dan **MSCI**, isi kolom simulasi bila perlu, lalu **Download Excel**.
5. Saat rating resmi tahun berikutnya keluar, upload laporannya. Aplikasi akan:
   - mengganti titik proyeksi dengan nilai aktual,
   - mencatat selisih proyeksi vs aktual di tab Gap (bagian Akurasi proyeksi),
   - menyiapkan proyeksi tahun berikutnya begitu SR barunya diupload.

**Tahun data.** Laporan Sustainalytics berlabel tahun N biasanya memakai data FY N−2. Contohnya, edisi 2026 (full update Des 2025) memakai FY2024. Karena itu, aplikasi membaca tahun data dari isi laporan, tidak memakai aturan tetap. SR yang lebih baru dari tahun data itu menjadi dasar proyeksi.

## Dasar perhitungan

**Sustainalytics (Metodologi ESG Risk Ratings v3.1)**

- Manageable risk = exposure × MRF
- Managed risk = manageable risk × management
- Unmanaged risk = exposure − managed risk
- Risk score = jumlah unmanaged risk semua MEI. Kategori: 0–10 Negligible, 10–20 Low, 20–30 Medium, 30–40 High, 40+ Severe.
- **Proyeksi:** skor indikator yang punya sinyal di SR terbaru diubah ke rentang skenario, lalu dihitung ulang dengan rumus di atas. Exposure, risk event, dan benchmark subindustri dianggap tetap.
  - Sinyal **kuat** masuk rentang proyeksi, misalnya cakupan ISO 14001/45001 atau jumlah fatalitas kontraktor dibanding angka di laporan rating.
  - Sinyal **lemah** hanya ditampilkan sebagai potensi tambahan, karena hasilnya tergantung benchmark yang tidak dipublikasikan (misalnya intensitas NOx/SOx).

**MSCI (ESG Ratings Methodology, Maret 2026)**

- Huruf dari IAS: 0–10 dibagi tujuh bagian sama besar (Exhibit 2).
- Buffer ±0.1 di setiap batas: huruf lama dipertahankan selama IAS masih di zona buffer (bagian 3.6.3).
- IAS = 10 × (WAKIS − minimum industri) / (maksimum − minimum) (Appendix 5). Batas minimum dan maksimum industri dibaca dari tabel "ESG Rating drill down" di laporan.
- WAKIS = rata-rata tertimbang key issue E dan S ditambah Governance Pillar Score (bobot minimal 33%).
- Laporan MSCI memuat tiga kolom: rating action sebelumnya, rating action terakhir, dan update laporan terakhir. Menurut catatan di laporan, **WAKIS dinamis** (ikut tanggal update), sedangkan **IAS statis** (ikut tanggal rating). Dari WAKIS terbaru, aplikasi menghitung IAS indikatif dan huruf yang akan didapat bila rating action dilakukan dengan data itu. Kalau berbeda dari huruf di laporan, aplikasi menandainya **"Belum update dari hitungan huruf"**.
- Akurasi indikasi diuji otomatis begitu rating action berikutnya keluar. Contoh: indikasi dari update 23 Jan 2026 adalah 3.94 (BB), dan rating action 23 Mar 2026 ternyata BB dengan IAS 3.7.

Semua proyeksi adalah **estimasi internal**, bukan nilai resmi lembaga rating.

## Website perusahaan (GitHub Actions)

Browser tidak bisa membaca isi website lain secara langsung, jadi isi website diambil oleh GitHub Actions:

1. Atur alamat dan halaman di `config/website.json`.
2. Jalankan workflow **Ambil isi website** dari tab Actions. Workflow ini juga berjalan otomatis setiap tanggal 2.
3. Hasilnya tersimpan di `data/website/index.json`, lalu dipakai untuk kutipan existing practice. Isi website memang publik, jadi aman disimpan di repo public.

Kalau dijalankan lokal, gunakan `python scripts/fetch_website.py`.

## Perawatan jangka panjang

- **Indikator, MEI, atau key issue baru** otomatis terbaca, karena nama dan bobotnya diambil dari PDF.
- **Penjelasan, kata kunci, dan rekomendasi** ada di `js/data/dictionary.js`. File ini bisa ditambah tanpa mengubah kode lain.
- **Aturan sinyal SR** ada di `js/engine/signals.js`, dan **pembaca data SR** ada di `js/parsers/sr.js`. Kalau format tabel SR berubah, pola regex di sini yang perlu disesuaikan.
- **Kalau tata letak PDF lembaga rating berubah,** sesuaikan `js/parsers/sustainalytics.js` atau `js/parsers/msci.js`. Peringatan di halaman Dokumen (misalnya "total bobot indikator bukan 100%") akan memberi tahu bila ada yang gagal terbaca.
- **Kalau metodologi berubah,** perbarui rumus di `js/engine/` dan catat versinya. Versi metodologi yang diupload ditampilkan di halaman Dokumen.

## Pengujian parser

```bash
cd tests
npm install pdfjs-dist@4.10.38
node run-parsers.mjs /path/laporan-sustainalytics.pdf /path/SR-2025.pdf
node dump-text.mjs /path/dokumen.pdf hasil.txt --columns   # lihat teks hasil ekstraksi
```

Jangan menyimpan PDF perusahaan di repo.

## Keterbatasan versi ini

- **Parser MSCI** diuji dengan dua "ESG Ratings Report" Pertamina (update 23 Jan 2026, model 4.3.3, dan 23 Nov 2026, model 5.0.1). Kalau format laporan berubah, cek tabel ekstraksi.
- **Sinyal otomatis dari SR** saat ini mencakup:
  - cakupan ISO 14001 dan ISO 45001,
  - fatalitas pekerja dan kontraktor,
  - intensitas NOx dan SOx.

  Indikator lain tetap bisa disimulasikan manual.
- **Kutipan existing practice** dicari dengan kata kunci, bukan dibaca dan dirangkum. Analisa yang lebih dalam direncanakan untuk versi dengan AI.

## Struktur folder

```
index.html              halaman utama
css/app.css             tampilan
js/app.js               tampilan dan alur aplikasi
js/pdf-text.js          ekstraksi teks PDF (pdf.js)
js/parsers/             pembaca laporan Sustainalytics, MSCI, SR, dan deteksi jenis dokumen
js/engine/              rumus Sustainalytics, aturan MSCI, sinyal SR
js/model.js             proyeksi, prioritas, akurasi
js/excel.js             ekspor Excel (ExcelJS)
js/data/dictionary.js   kamus penjelasan dan rekomendasi
vendor/                 pdf.js 4.10.38 dan ExcelJS 4.4.0 (lisensi di masing-masing folder)
config/website.json     alamat website untuk GitHub Actions
scripts/fetch_website.py pengambil isi website
.github/workflows/      GitHub Pages dan pengambilan website
tests/                  uji parser dengan PDF asli
```
