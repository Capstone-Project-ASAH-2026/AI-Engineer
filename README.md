# Gerai Muslim — Layanan AI Kurator Buku & Asisten Belanja

Repositori kerja **AI Engineer (AE / Gen AI)** untuk fitur **Tanya Kurator Buku** dan **Asisten Belanja AI** pada platform **Gerai Muslim** (`https://geraimuslim.sever.my.id/`).

**Tim Gen AI (AE):** Salsa Meizira Putri & Abdurrahman Abdul Hamid

---

## 1. Latar Belakang & Permasalahan yang Diselesaikan

### i. Pengguna Sasaran
- **Orang tua, ayah/bunda, guru PAUD/TK/SD, serta pembeli umum** yang mencari buku anak Islami, *board book* balita, komik/novel remaja, buku parenting, atau mainan edukasi Montessori di toko online **Gerai Muslim** (Depok).
- **Tim Full-Stack (`backend-gerai-muslim` & `frontend-gerai-muslim`)** yang membutuhkan layanan REST API AI siap integrasi untuk mengaktifkan widget **Tanya Kurator Buku**.

### ii. Kondisi Sebelum Ada Solusi & Permasalahan yang Diselesaikan
- Katalog Gerai Muslim memiliki **117+ produk** dari **13 penerbit resmi**, **9 kategori**, **5 rentang usia**, serta status stok yang beragam (**Ready Stok**, **Pre-Order** dengan estimasi cetak ulang berbeda-beda, dan **Stok Habis**).
- Sebelum ada asisten AI, pelanggan harus menelusuri katalog secara manual satu per satu atau menghubungi WhatsApp admin toko hanya untuk menanyakan kecocokan usia anak, produk yang masih Ready/Pre-Order, atau pilihan buku sesuai anggaran tertentu.
- Widget **Tanya Kurator Buku** di storefront sudah tersedia tetapi belum terhubung ke model AI (`HTTP 503`).

---

## 2. Sumber Data, Dataset & Library

Seluruh sumber data, dataset, dan library yang digunakan dalam proyek ini:
- **Katalog Produk & Kategori Resmi Gerai Muslim**: Diambil dari REST API publik toko (`https://geraimuslim.sever.my.id/api/products`, `/api/categories`, `/api/products/filters`) dan disimpan di `data/raw/products.json` & `data/raw/categories.json`.
- **Dataset Intent Pelanggan Gerai Muslim (`data/raw/intent_dataset.json`)**: 80 pertanyaan berlabel seimbang (4 kelas × 20 sampel) yang disusun sesuai domain buku anak Islami, status Pre-Order, filter anggaran, dan guardrail luar topik.
- **Library & SDK**: `@google/genai` (Gemini API SDK resmi sisi server), `express` + `cors` (REST API server), `tsx` / `typescript`, `react` + `tailwindcss` (workbench uji coba).

---

## 3. Preprocessing Data & Pemeriksaan Keseimbangan Kelas

### A. Preprocessing Katalog (`server/ai/preprocess.ts`)
Dijalankan via `npm run preprocess` (`data/raw/` → `data/processed/`):
1. Pembersihan tag HTML, spasi berlebih, dan karakter baris baru tidak konsisten pada deskripsi mentah.
2. Normalisasi harga efektif (`effective_price`), persentase diskon, dan pemetaan status ketersediaan (`ready_stock`, `preorder`, `out_of_stock`).
3. Ekstraksi kata kunci domain buku Islami & pemetaan tag sinonim usia (`0-3 Tahun`, `4-6 Tahun`, `7-12 Tahun`, `13+ Tahun`, `Parenting & Umum`).
4. Pembentukan dokumen konteks RAG ringkas (`rag_document`).

| Metrik Preprocessing Katalog | Nilai |
| --- | --- |
| Total Produk Katalog | 117 produk (9 kategori, 13 penerbit) |
| Distribusi Ketersediaan | 90 Ready Stok · 16 Pre-Order · 11 Stok Habis |
| Produk Diskon Aktif | 40 produk |
| Ukuran Teks Mentah Total | 115.392 karakter (rata-rata 986 kar/produk) |
| Ukuran Dokumen RAG Final | 61.320 karakter (rata-rata 524 kar/produk) |
| **Efisiensi / Kompresi Karakter** | **46,9% lebih ringkas** |

### B. Keseimbangan Dataset Klasifikasi Intent (`data/raw/intent_dataset.json`)
Dataset klasifikasi memiliki distribusi **seimbang sempurna (20 sampel per kelas, total 80 sampel)**:
- `rekomendasi_usia`: 20 sampel
- `cek_preorder_stok`: 20 sampel
- `cari_produk_budget`: 20 sampel
- `out_of_scope`: 20 sampel

---

## 4. Model AI Utama yang Dibangun Sendiri (Custom ML Intent Classifier)

Sesuai ketentuan proyek (**tidak mengganti model AI utama dengan API pihak ketiga maupun memakai TensorFlow Hub / AutoML**), sistem terlebih dahulu melatih **dua model klasifikasi teks dari nol** (`server/ai/customClassifier.ts`) pada fitur N-Gram / TF-IDF dari dataset Gerai Muslim (pembagian *stratified split* 75% latih / 25% uji):

1. **Multinomial Naive Bayes (Custom)**: Bag-of-Words Unigram+Bigram dengan *Laplace Smoothing* ($\alpha = 0.5$).
2. **Softmax Logistic Regression (Custom)**: Vektor TF-IDF Unigram+Bigram dengan *L2-Regularized Gradient Descent*.

| Model AI (Dilatih Sendiri) | Accuracy | Macro Precision | Macro Recall | Macro F1-Score | Ukuran Vocab |
| --- | --- | --- | --- | --- | --- |
| **Multinomial Naive Bayes (Custom)** | 85,0% | 86,7% | 85,0% | 85,4% | 737 fitur |
| **Softmax Logistic Regression (Custom)** | 85,0% | 86,7% | 85,0% | 85,4% | 737 fitur |

Model terlatih sendiri ini (`customIntentClassifier`) aktif berjalan di awal alur `POST /chat` dan `POST /api/assistant/chat` untuk mengklasifikasikan intent pelanggan sebelum masuk ke *Hybrid Weighted Retriever* dan lapisan generatif.

---

## 5. Fitur Generatif AI (Gemini API + Hybrid RAG) & Perbandingan Konfigurasi

Sebagai **fitur tambahan generatif AI** (Main Quest poin 5 & Side Quest RAG), hasil retrieval dari katalog terpreprocessing dipadukan dengan Gemini API (`@google/genai`, `responseSchema` JSON terstruktur + validasi anti-halusinasi ID produk).

Evaluasi dilakukan pada **5 skenario uji terstandar** (`E01`–`E05`) dengan metrik yang sama:

| Konfigurasi | Model & ThinkingLevel | Strategi Retrieval | Skor Total | Grounding Accuracy | Retrieval Hit Rate | Guardrail Accuracy | Schema Compliance | Latensi Rata-rata | Token / Kueri |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Config A (Baseline)** | `gemini-3.5-flash-lite` (`MINIMAL`) | `lexical-top3` | 94,0% | 100,0% | 80,0% | 100,0% | 100,0% | 2.622 ms | 1.071 |
| **Config B (Produksi)** | `gemini-3.5-flash-lite` (`LOW`) | `hybrid-top6` | **100,0%** | **100,0%** | **100,0%** | **100,0%** | **100,0%** | **2.798 ms** | **1.647** |
| **Config C (Deep)** | `gemini-3.5-flash-lite` (`MEDIUM`) | `hybrid-top8` | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 5.981 ms | 2.646 |

### Alasan Pemilihan Config B (`flash-lite-hybrid`)
- **+20% Retrieval Hit Rate** dibanding Config A pada kueri multi-kriteria (usia + batas harga di bawah Rp40.000).
- **2,1× lebih cepat** (`2.798 ms` vs `5.981 ms`) dan **37,8% lebih hemat token** dibanding Config C dengan akurasi sama-sama **100,0%**.
- Pengujian pembanding terhadap `gemini-4-hydrogen` (Config D) mencatat batas kuota Free Tier **20 req/hari (5 RPM)**, sehingga `gemini-3.5-flash-lite` jauh lebih stabil untuk trafik storefront produksi.

---

## 6. Dokumentasi API Key & Kontrak Integrasi Tim Full-Stack (FS)

### A. Dokumentasi API Key (`GEMINI_API_KEY`) & Environment Variable
1. **Apa itu `GEMINI_API_KEY`?** Kunci autentikasi resmi untuk memanggil model Gemini dari **Google AI Studio** (`https://aistudio.google.com/apikey`).
2. **Di mana dipasang?** Wajib disimpan hanya di environment variable server AI (`.env`, **tidak pernah** di kode frontend/browser dan **tidak boleh** di-commit ke GitHub):
   ```env
   GEMINI_API_KEY="AIzaSy..."
   ```
3. **Apa yang dipasang di Backend FS (`backend-gerai-muslim`)?**
   Sesuai `src/services/ragProxy.service.js` di repo `backend-gerai-muslim`, tim FS **tidak perlu menaruh `GEMINI_API_KEY` di frontend** dan cukup mengatur:
   ```env
   RAG_API_URL="https://<url-server-ai-anda>"
   RAG_TIMEOUT_MS=15000
   ```
   Tidak ada header API key khusus antara `backend-gerai-muslim` dan server AI ini (cukup `Content-Type: application/json`), karena seluruh pemanggilan `GEMINI_API_KEY` sudah ditangani di sisi server AI.

### B. Endpoint Kompatibel `RAG_API_URL` (`backend-gerai-muslim/src/services/ragProxy.service.js`)
- `GET /health` → `{ "status": "ok", "service": "ai-service", "model": "gemini-3.5-flash-lite" }`
- `POST /chat` → Request: `{ "question": string (1-500 kar.), "session_id": string }` → Response `200 OK`:
  ```json
  {
    "answer": "Assalamualaikum Ayah Bunda! ...",
    "is_out_of_scope": false,
    "sources": [
      {
        "id": 95,
        "name": "The Journey Of Rasulullah Muhammad Ahlan Sirah Nabawiyah",
        "slug": "the-journey-of-rasulullah-muhammad-ahlan-sirah-nabawiyah",
        "price": 115000,
        "effective_price": 115000,
        "is_preorder": true,
        "preorder_estimate": "cetak ulang ke-3"
      }
    ]
  }
  ```
- `POST /sync-products` → Webhook otomatis saat admin mengubah produk (`{ "status": "ok", "synced": true }`).
- Error handling standar: `400` jika `question` kosong / >500 karakter, `503` jika layanan AI / kuota Gemini sedang terganggu.

### C. Endpoint Storefront & Workbench Tambahan
- `POST /api/assistant/chat` — Mengembalikan `{ "status": "ok", "data": { answer, sources, is_out_of_scope, intent_prediction, model_used, latency_ms } }`
- `GET /api/assistant/health` — Cek kesiapan model, jumlah produk terindeks, dan status `GEMINI_API_KEY`
- `GET /api/eval/ml-comparison` & `GET /api/eval/results` — Hasil evaluasi model klasifikasi sendiri & benchmark Gemini RAG

---

## 7. Cara Menjalankan Lokal / Deployment

```bash
npm install
npm run preprocess   # Preprocessing 117 produk katalog
npm run eval         # Evaluasi benchmark model
npm run dev          # Jalankan server full-stack di port 3000
```
Produksi:
```bash
npm run build && npm start
```
