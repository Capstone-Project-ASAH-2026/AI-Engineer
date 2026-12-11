# Gerai Muslim — Layanan AI Kurator Buku & Asisten Belanja

Repositori kerja **AI Engineer (AE / Gen AI)** untuk fitur **Tanya Kurator Buku** dan **Asisten Belanja AI** pada platform **Gerai Muslim** (`https://geraimuslim.sever.my.id/`).

**Tim Gen AI (AE):** Salsa Meizira Putri & Abdurrahman Abdul Hamid

---

## 1. Ringkasan Tugas & Arsitektur

1. **Preprocessing Data Katalog (`server/ai/preprocess.ts`)**: Mengambil 117 produk & 9 kategori resmi Gerai Muslim, membersihkan teks deskripsi, menormalisasi harga diskon, memetakan status ketersediaan (`ready_stock`, `preorder`, `out_of_stock`), mengekstrak kata kunci Islami & tag rentang usia, serta membentuk dokumen RAG ringkas.
2. **Hybrid Weighted RAG & Gemini API (`server/ai/retriever.ts`, `server/ai/assistant.ts`)**: Menggabungkan skor TF-IDF leksikal dengan deteksi intent otomatis (usia anak, status Pre-Order, format buku, penerbit, dan batas harga) sebelum memanggil Gemini API (`@google/genai`) dengan `responseSchema` JSON terstruktur dan filter anti-halusinasi ID produk.
3. **API Produksi Siap Pakai untuk Full-Stack (`server.ts`)**: Menyediakan `POST /api/assistant/chat` dengan skema payload 1:1 sesuai widget frontend `Tanya Kurator Buku` di `geraimuslim.sever.my.id`.
4. **Evaluasi & Perbandingan Konfigurasi Model (`server/ai/evaluator.ts`)**: Menguji dan membandingkan konfigurasi model pada skenario uji yang sama menggunakan metrik terstandar.

---

## 2. Hasil Preprocessing Katalog

Dijalankan melalui perintah `npm run preprocess` (sumber: `data/raw/products.json` & `data/raw/categories.json` → output: `data/processed/`):

| Metrik Preprocessing | Nilai |
| --- | --- |
| Total Produk Katalog | 117 produk (9 kategori, 13 penerbit) |
| Distribusi Ketersediaan | 90 Ready Stok · 16 Pre-Order · 11 Stok Habis |
| Produk Diskon Aktif | 40 produk |
| Ukuran Teks Mentah Total | 115.392 karakter (rata-rata 986 kar/produk) |
| Ukuran Dokumen RAG Final | 61.320 karakter (rata-rata 524 kar/produk) |
| **Efisiensi / Kompresi Karakter** | **46,9% lebih ringkas** |

---

## 3. Perbandingan Model & Konfigurasi AI

Evaluasi dilakukan pada **5 skenario uji terstandar** (`E01` rekomendasi usia 4–6 tahun, `E02` cek buku Sirah Pre-Order, `E03` mainan edukasi balita/TK, `E04` filter buku berhitung/Al-Qur'an di bawah Rp40.000, `E05` guardrail pertanyaan *out-of-scope* pemrograman) menggunakan metrik yang sama:

- **Grounding Accuracy (%)**: Semua produk yang direkomendasikan benar-benar ada di konteks katalog dan sesuai constraint (harga/status) tanpa halusinasi.
- **Retrieval Hit Rate (%)**: Retriever berhasil memunculkan produk target yang relevan pada `sources`.
- **Guardrail Accuracy (%)**: Menolak pertanyaan di luar topik toko buku/edukasi Islami dengan `is_out_of_scope: true` dan `sources: []`.
- **Schema Compliance (%)**: Output memenuhi kontrak JSON (`answer`, `sources`, `is_out_of_scope`).

| Konfigurasi | Model & ThinkingLevel | Strategi Retrieval | Skor Total | Grounding Accuracy | Retrieval Hit Rate | Guardrail Accuracy | Schema Compliance | Latensi Rata-rata | Token / Kueri |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Config A (Baseline)** | `gemini-3.5-flash-lite` (`MINIMAL`) | `lexical-top3` | 94,0% | 100,0% | 80,0% | 100,0% | 100,0% | 2.622 ms | 1.071 |
| **Config B (Produksi)** | `gemini-3.5-flash-lite` (`LOW`) | `hybrid-top6` | **100,0%** | **100,0%** | **100,0%** | **100,0%** | **100,0%** | **2.798 ms** | **1.647** |
| **Config C (Deep)** | `gemini-3.5-flash-lite` (`MEDIUM`) | `hybrid-top8` | 100,0% | 100,0% | 100,0% | 100,0% | 100,0% | 5.981 ms | 2.646 |

### Catatan Pengujian Model `gemini-4-hydrogen` (Config D)
Pengujian komparatif juga dijalankan terhadap **`gemini-4-hydrogen`** (`ThinkingLevel.LOW`, `hybrid-top6`). Pada uji beban batch menggunakan API Key Free Tier, `gemini-4-hydrogen` terkena pembatasan kuota Free Tier sebesar **20 request/hari (5 RPM)** (`RESOURCE_EXHAUSTED`), sedangkan **`gemini-3.5-flash-lite` (Config B)** stabil menyelesaikan seluruh benchmark dengan akurasi **100,0%**, **2,1× lebih cepat** (`2.798 ms` vs `5.981 ms`) serta **37,8% lebih hemat token** dibanding Config C (`1.647` vs `2.646` token/kueri), sekaligus **+20% lebih tinggi Retrieval Hit Rate** dibanding Config A pada kueri multi-kriteria (usia + batas budget). Oleh karena itu, **Config B (`flash-lite-hybrid`)** ditetapkan sebagai konfigurasi produksi default.

Untuk menjalankan ulang benchmark secara langsung:
```bash
npm run eval
```

---

## 4. Kontrak API untuk Integrasi Full-Stack (FS)

### A. Endpoint Utama Storefront
`POST /api/assistant/chat`

**Request Body (`application/json`):**
```json
{
  "question": "Ada buku Sirah Nabawiyah yang sedang Pre-Order?",
  "session_id": "web-storefront"
}
```
- `question` *(string, wajib, maks. 500 karakter)*: Pertanyaan pelanggan dari widget **Tanya Kurator Buku**.
- `session_id` *(string, opsional)*: Pengenal sesi untuk memori percakapan singkat.
- `config_id` *(string, opsional, default `"flash-lite-hybrid"`)*: Pilihan konfigurasi (`flash-lite-lexical`, `flash-lite-hybrid`, `flash-lite-deep`, `hydrogen-hybrid-low`).

**Response Sukses (`HTTP 200 OK`):**
```json
{
  "status": "ok",
  "data": {
    "answer": "Assalamualaikum Ayah Bunda! ...",
    "sources": [
      {
        "id": 95,
        "name": "The Journey Of Rasulullah Muhammad Ahlan Sirah Nabawiyah",
        "slug": "the-journey-of-rasulullah-muhammad-ahlan-sirah-nabawiyah",
        "price": 115000,
        "effective_price": 115000,
        "is_preorder": true,
        "preorder_estimate": "cetak ulang ke-3",
        "stock": 0,
        "stock_status": "preorder",
        "publisher": "Ahlan",
        "age_range": "7-12 Tahun",
        "book_format": "Hardcover",
        "category_name": "Kisah Islami & Sirah",
        "image_url": "/uploads/products/gm-olsera-95.jpg"
      }
    ],
    "is_out_of_scope": false,
    "model_used": "gemini-3.5-flash-lite",
    "config_id": "flash-lite-hybrid",
    "retrieved_count": 6,
    "latency_ms": 1420
  }
}
```

### B. Endpoint Kompatibel `RAG_API_URL` (`backend-gerai-muslim/src/services/ragProxy.service.js`)
Backend tim FS (`ragProxy.service.js`) memanggil langsung route berikut melalui `RAG_API_URL`:
- `GET /health` → `{ "status": "ok", "service": "ai-service" }`
- `POST /chat` → Request `{ "question": string, "session_id": string }` → Response flat `{ "answer": string, "is_out_of_scope": boolean, "sources": [...] }`
- `POST /sync-products` → Webhook otomatis saat admin mengubah katalog (`{ "status": "ok", "synced": true }`)

### C. Endpoint Pendukung Workbench
- `GET /api/assistant/health` — Cek kesiapan model, jumlah produk terindeks, dan status `GEMINI_API_KEY`.
- `GET /api/assistant/configs` — Daftar konfigurasi model yang tersedia.
- `GET /api/catalog/report` — Laporan hasil preprocessing katalog.
- `POST /api/catalog/sync-live` — Sinkronisasi ulang katalog langsung dari `https://geraimuslim.sever.my.id/api/products`.
- `GET /api/eval/results` & `POST /api/eval/run` — Membaca atau menjalankan ulang benchmark perbandingan model.

---

## 5. Cara Menjalankan Lokal / Deployment

1. Pastikan `GEMINI_API_KEY` terisi pada environment server (jangan menaruh API key di frontend).
2. Jalankan preprocessing (jika ada pembaruan katalog):
   ```bash
   npm run preprocess
   ```
3. Jalankan server full-stack (port `3000`):
   ```bash
   npm run dev
   ```
4. Build produksi:
   ```bash
   npm run build && npm start
   ```
