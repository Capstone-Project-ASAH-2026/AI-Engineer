import { RefreshCw, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PreprocessedProduct, PreprocessingReport } from '../types';

interface SearchHit {
  product: PreprocessedProduct;
  score: number;
  matchedSignals: string[];
}

interface SearchIntent {
  tokens: string[];
  ageRange?: string;
  wantsPreorder: boolean;
  bookFormat?: string;
  publisher?: string;
  maxPrice?: number;
  categoryHint?: string;
}

export function PreprocessingView() {
  const [report, setReport] = useState<PreprocessingReport | null>(null);
  const [products, setProducts] = useState<PreprocessedProduct[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<PreprocessedProduct | null>(null);
  const [searchQuery, setSearchQuery] = useState('board book bayi 0-3 tahun');
  const [retrievalMode, setRetrievalMode] = useState<'lexical-top3' | 'hybrid-top6' | 'hybrid-top8'>('hybrid-top6');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [intent, setIntent] = useState<SearchIntent | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  async function loadReport() {
    const resp = await fetch('/api/catalog/report');
    const data = await resp.json();
    if (data.status === 'ok') {
      setReport(data.report);
      setProducts(data.sample_products || []);
      if (data.sample_products?.length > 0 && !selectedProduct) {
        setSelectedProduct(data.sample_products[0]);
      }
    }
  }

  async function runSearch(q: string, mode: 'lexical-top3' | 'hybrid-top6' | 'hybrid-top8') {
    setIsSearching(true);
    try {
      const resp = await fetch(
        `/api/catalog/search?q=${encodeURIComponent(q)}&mode=${encodeURIComponent(mode)}`
      );
      const data = await resp.json();
      if (data.status === 'ok') {
        setHits(data.hits || []);
        setIntent(data.intent || null);
        if (data.hits?.length > 0) {
          setSelectedProduct(data.hits[0].product);
        }
      }
    } finally {
      setIsSearching(false);
    }
  }

  useEffect(() => {
    loadReport();
    runSearch(searchQuery, retrievalMode);
  }, []);

  async function handleSyncLive() {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const resp = await fetch('/api/catalog/sync-live', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.message || 'Gagal sinkronisasi katalog.');
      }
      setReport(data.report);
      setSyncMessage(
        `Berhasil sinkronisasi ${data.report.total_products} produk langsung dari geraimuslim.sever.my.id.`
      );
      await loadReport();
      await runSearch(searchQuery, retrievalMode);
    } catch (err: unknown) {
      setSyncMessage(err instanceof Error ? err.message : 'Gagal sinkronisasi.');
    } finally {
      setIsSyncing(false);
    }
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E7E2D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#57534E]">
            02. Pipeline Data &amp; Pengindeksan Hybrid RAG
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
            Preprocessing Katalog &amp; Retrieval
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            Pembersihan teks deskripsi, normalisasi harga diskon, klasifikasi status stok/pre-order, ekstraksi kata kunci Islami, dan pembentukan dokumen RAG ringkas dari katalog asli Gerai Muslim.
          </p>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={handleSyncLive}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
          {isSyncing ? 'Menyinkronkan...' : 'Sinkron Katalog Live'}
        </button>
      </div>

      {syncMessage && (
        <div className="rounded-lg border border-[#E7E2D8] bg-white px-4 py-3 text-xs text-[#1C1917]">
          {syncMessage}
        </div>
      )}

      {/* 4-column preprocessing metrics strip */}
      {report && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <p className="text-xs text-[#57534E]">Total Produk Terindeks</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#1C1917] tabular-nums">
              {report.total_products}
            </p>
            <p className="mt-1 text-xs text-[#78716C]">
              {report.total_categories} kategori · {report.discounted_count} produk diskon
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <p className="text-xs text-[#57534E]">Distribusi Ketersediaan</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#1B4332] tabular-nums">
              {report.in_stock_count} Ready
            </p>
            <p className="mt-1 text-xs text-[#78716C] tabular-nums">
              {report.preorder_count} Pre-Order · {report.out_of_stock_count} Stok Habis
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <p className="text-xs text-[#57534E]">Efisiensi Token (Kompresi)</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#1C1917] tabular-nums">
              {report.compression_ratio_percent}%
            </p>
            <p className="mt-1 text-xs text-[#78716C] tabular-nums">
              {report.raw_total_chars.toLocaleString('id-ID')} →{' '}
              {report.processed_rag_chars.toLocaleString('id-ID')} karakter
            </p>
          </div>

          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <p className="text-xs text-[#57534E]">Rata-rata Ukuran Chunk RAG</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#1C1917] tabular-nums">
              {report.avg_processed_chars} kar
            </p>
            <p className="mt-1 text-xs text-[#78716C] tabular-nums">
              Turun dari {report.avg_raw_chars} kar mentah/produk
            </p>
          </div>
        </div>
      )}

      {/* Interactive Retriever Tester + Raw vs Processed Inspector */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-6 rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917]">
                Uji Coba Hybrid Retriever
              </h2>
              <p className="text-xs text-[#57534E]">
                Lihat bagaimana kueri pelanggan diekstrak menjadi sinyal usia, format, pre-order, dan harga.
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#FAF8F4] p-1 border border-[#E7E2D8]">
              {(['lexical-top3', 'hybrid-top6', 'hybrid-top8'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setRetrievalMode(m);
                    runSearch(searchQuery, m);
                  }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    retrievalMode === m
                      ? 'bg-white text-[#1C1917] shadow-xs font-semibold'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(searchQuery, retrievalMode);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#78716C]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Contoh: buku sirah pre-order atau board book balita..."
                className="w-full rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] py-2 pl-9 pr-3 text-sm text-[#1C1917] focus:border-[#1B4332] focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={isSearching}
              className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cari Indeks
            </button>
          </form>

          {intent && (
            <div className="border-t border-[#E7E2D8] pt-3 text-xs text-[#57534E] space-y-1">
              <p className="font-semibold text-[#1C1917]">Sinyal Intent Terdeteksi:</p>
              <p className="font-mono text-[11px]">
                token: [{intent.tokens.join(', ')}]
                {intent.ageRange ? ` · usia: ${intent.ageRange}` : ''}
                {intent.wantsPreorder ? ' · pre-order: true' : ''}
                {intent.bookFormat ? ` · format: ${intent.bookFormat}` : ''}
                {intent.maxPrice ? ` · max_harga: Rp${intent.maxPrice.toLocaleString('id-ID')}` : ''}
              </p>
            </div>
          )}

          <div className="divide-y divide-[#E7E2D8] border-t border-[#E7E2D8]">
            {hits.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#57534E]">
                Tidak ada dokumen katalog yang melampaui ambang skor untuk kueri ini.
              </p>
            ) : (
              hits.map((hit) => {
                const isSelected = selectedProduct?.id === hit.product.id;
                return (
                  <button
                    key={hit.product.id}
                    type="button"
                    onClick={() => setSelectedProduct(hit.product)}
                    className={`flex w-full items-start justify-between gap-3 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#FAF8F4] px-2 -mx-2 rounded-lg' : 'hover:bg-[#FAF8F4]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#1C1917]">
                        #{hit.product.id} · {hit.product.name}
                      </p>
                      <p className="mt-0.5 text-xs text-[#57534E]">
                        {hit.product.age_range} · {hit.product.book_format} · {hit.product.publisher}
                      </p>
                      {hit.matchedSignals.length > 0 && (
                        <p className="mt-1 font-mono text-[11px] text-[#1B4332]">
                          sinyal: {hit.matchedSignals.join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#1C1917] tabular-nums shrink-0">
                      skor {hit.score.toFixed(2)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Raw vs Preprocessed RAG Document Diff */}
        <div className="lg:col-span-6 rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Inspeksi Dokumen RAG Terpreprocessing
            </h2>
            <p className="mt-0.5 text-xs text-[#57534E]">
              Klik produk di sebelah kiri untuk melihat hasil pembersihan &amp; kompresi teks sebelum masuk ke prompt Gemini.
            </p>
          </div>

          {selectedProduct ? (
            <div className="space-y-4 border-t border-[#E7E2D8] pt-4">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#1C1917]">
                  {selectedProduct.name}
                </h3>
                <span className="font-mono text-xs text-[#57534E] tabular-nums shrink-0">
                  {selectedProduct.raw_char_count} → {selectedProduct.processed_char_count} kar
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#1B4332]">
                  Dokumen RAG Final (Dikirim ke Model)
                </p>
                <pre className="mt-1.5 whitespace-pre-wrap rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-3.5 font-mono text-xs leading-relaxed text-[#1C1917]">
                  {selectedProduct.rag_document}
                </pre>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#57534E]">
                  Kata Kunci Domain Terekstrak
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  {selectedProduct.keywords.join(' · ') || 'Tidak ada kata kunci khusus'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#57534E]">
                  Deskripsi Bersih Lengkap
                </p>
                <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line rounded-lg border border-[#E7E2D8] bg-white p-3 text-xs leading-relaxed text-[#44403C]">
                  {selectedProduct.clean_description}
                </p>
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-xs text-[#57534E]">
              Memuat sampel produk...
            </p>
          )}
        </div>
      </div>

      {/* Category & Age Distribution Table */}
      {report && (
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
          <h2 className="text-sm font-semibold text-[#1C1917]">
            Ringkasan Cakupan Katalog Berdasarkan Kelompok Usia &amp; Kategori
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-8 md:grid-cols-2">
            <div>
              <p className="text-xs font-semibold text-[#57534E] mb-2">Kelompok Usia</p>
              <div className="divide-y divide-[#E7E2D8] border-t border-[#E7E2D8]">
                {Object.entries(report.age_distribution).map(([age, count]) => (
                  <div key={age} className="flex items-center justify-between py-2 text-xs">
                    <span className="text-[#1C1917]">{age}</span>
                    <span className="font-mono font-semibold text-[#1C1917] tabular-nums">
                      {count} produk
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#57534E] mb-2">Format Produk</p>
              <div className="divide-y divide-[#E7E2D8] border-t border-[#E7E2D8]">
                {Object.entries(report.format_distribution)
                  .sort((a, b) => b[1] - a[1])
                  .map(([fmt, count]) => (
                    <div key={fmt} className="flex items-center justify-between py-2 text-xs">
                      <span className="text-[#1C1917]">{fmt}</span>
                      <span className="font-mono font-semibold text-[#1C1917] tabular-nums">
                        {count} produk
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
