# AI Engineer — Eksperimen RAG Asisten Belanja Gerai Muslim (`AI-Engineer`)

Repositori riset, eksperimen *Retrieval-Augmented Generation (RAG)*, rekayasa *prompt*, dan evaluasi akurasi untuk **Tanya Kurator Buku** Gerai Muslim (Capstone Project Asah 2026 — Tim `A26-CS237`).

## Sumber Data Katalog

Data produk nyata (117+ buku anak Islami, jenjang usia, penerbit, harga, status Pre-Order, dan deskripsi) diambil langsung dari REST API `backend-gerai-muslim`:

- Daftar katalog: `GET /api/products?limit=200`
- Detail buku per slug: `GET /api/products/:slug`

## Struktur Direktori

```text
AI-Engineer/
├── notebooks/      # Eksperimen chunking, embedding, dan evaluasi retrieval (.ipynb)
├── data/           # Snapshot katalog bersih & dataset pertanyaan uji (QA pairs)
├── prompts/        # Template system prompt Kurator Buku & guardrail out-of-scope
└── evaluation/     # Skrip & hasil metrik evaluasi (relevance, faithfulness, latency)
```

## Ketentuan Guardrail Domain

- Menjawab pertanyaan seputar rekomendasi buku anak Islami berdasarkan rentang usia (`0-3 Tahun`, `4-6 Tahun`, `7-12 Tahun`, `Parenting & Keluarga`), kategori, harga, stok, dan jadwal Pre-Order.
- Menandai `is_out_of_scope: true` untuk pertanyaan di luar konteks toko buku Gerai Muslim agar widget storefront menampilkan jawaban penolakan yang santun.
- Setelah eksperimen tervalidasi, model/pipeline dipindahkan ke repositori **`AI-Service`**.
