import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import type { HealthResponse } from '../types';

interface FsDocsViewProps {
  health: HealthResponse | null;
}

export function FsDocsView({ health }: FsDocsViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://geraimuslim-ai.example.com';

  function copyBlock(key: string, text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  const requestExample = JSON.stringify(
    {
      question: 'Ada buku Sirah Nabawiyah yang sedang Pre-Order?',
      session_id: 'web-storefront',
    },
    null,
    2
  );

  const responseExample = JSON.stringify(
    {
      status: 'ok',
      data: {
        answer:
          'Assalamualaikum Ayah Bunda! Untuk buku Sirah Nabawiyah yang sedang Pre-Order, kami memiliki The Journey Of Rasulullah Muhammad Ahlan Sirah Nabawiyah (Rp115.000 · Pre-Order: cetak ulang ke-3).',
        sources: [
          {
            id: 95,
            name: 'The Journey Of Rasulullah Muhammad Ahlan Sirah Nabawiyah',
            slug: 'the-journey-of-rasulullah-muhammad-ahlan-sirah-nabawiyah',
            price: 115000,
            effective_price: 115000,
            is_preorder: true,
            preorder_estimate: 'cetak ulang ke-3',
            stock: 0,
            stock_status: 'preorder',
            publisher: 'Ahlan',
            age_range: '7-12 Tahun',
            book_format: 'Hardcover',
            category_name: 'Kisah Islami & Sirah',
            image_url: '/uploads/products/gm-olsera-95.jpg',
          },
        ],
        is_out_of_scope: false,
        model_used: 'gemini-3.5-flash-lite',
        config_id: 'flash-lite-hybrid',
        retrieved_count: 6,
        latency_ms: 1420,
      },
    },
    null,
    2
  );

  const fsBackendSnippet = `// Contoh integrasi di Backend Full-Stack (Express / Node.js)
// Menggantikan response 503 pada route POST /api/assistant/chat di geraimuslim.sever.my.id

app.post('/api/assistant/chat', async (req, res) => {
  const { question, session_id = 'web-storefront' } = req.body;

  const aiResp = await fetch('${origin}/api/assistant/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, session_id }),
  });

  const payload = await aiResp.json();
  return res.status(aiResp.status).json(payload);
});`;

  const curlSnippet = `curl -X POST "${origin}/api/assistant/chat" \\
  -H "Content-Type: application/json" \\
  -d '{"question":"Rekomendasi buku adab untuk anak usia 4-6 tahun","session_id":"web-storefront"}'`;

  return (
    <section className="space-y-8">
      <div className="border-b border-[#E7E2D8] pb-6">
        <p className="text-xs font-medium text-[#57534E]">
          04. Serah Terima AE → Tim Full-Stack (FS)
        </p>
        <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
          Kontrak API &amp; Panduan Integrasi Backend
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#57534E]">
          Format request dan response sudah diselaraskan persis dengan widget <span className="font-semibold text-[#1C1917]">Tanya Kurator Buku</span> yang sudah terpasang di frontend <span className="font-mono text-xs">geraimuslim.sever.my.id</span>, sehingga tim FS cukup menyambungkan endpoint tanpa mengubah komponen UI.
        </p>
      </div>

      {/* Readiness checklist */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
          <p className="text-xs text-[#57534E]">Status Kesiapan Layanan</p>
          <p className="mt-2 font-mono text-lg font-semibold text-[#1B4332]">
            {health?.status === 'ready' ? 'READY · Siap Pakai' : health?.status || 'Memeriksa...'}
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            Model default: {health?.default_model || 'gemini-3.5-flash-lite'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
          <p className="text-xs text-[#57534E]">Endpoint Utama Storefront</p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#1C1917] break-all">
            POST /api/assistant/chat
          </p>
          <p className="mt-1 text-xs text-[#78716C]">
            CORS aktif · Validasi input maksimal 500 karakter
          </p>
        </div>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
          <p className="text-xs text-[#57534E]">Health Check Monitoring</p>
          <p className="mt-2 font-mono text-sm font-semibold text-[#1C1917] break-all">
            GET /api/assistant/health
          </p>
          <p className="mt-1 text-xs text-[#78716C] tabular-nums">
            {health?.catalog_products ?? 117} produk terpreprocessing aktif
          </p>
        </div>
      </div>

      {/* Request & Response Side-by-Side */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Request Body (JSON)
            </h2>
            <button
              type="button"
              onClick={() => copyBlock('req', requestExample)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332] hover:underline cursor-pointer"
            >
              {copiedKey === 'req' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'req' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
          <pre className="overflow-auto rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-4 font-mono text-xs leading-relaxed text-[#1C1917]">
            {requestExample}
          </pre>
          <div className="space-y-1.5 text-xs text-[#57534E]">
            <p>
              <span className="font-mono text-[#1C1917]">question</span> (wajib, string, 1–500 karakter): Pertanyaan pelanggan dari widget chat.
            </p>
            <p>
              <span className="font-mono text-[#1C1917]">session_id</span> (opsional, string): ID sesi untuk menjaga konteks percakapan singkat.
            </p>
            <p>
              <span className="font-mono text-[#1C1917]">config_id</span> (opsional, default <span className="font-mono">flash-lite-hybrid</span>): Pilihan konfigurasi model.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Response Sukses (HTTP 200)
            </h2>
            <button
              type="button"
              onClick={() => copyBlock('res', responseExample)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332] hover:underline cursor-pointer"
            >
              {copiedKey === 'res' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'res' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
          <pre className="max-h-72 overflow-auto rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-4 font-mono text-xs leading-relaxed text-[#1C1917]">
            {responseExample}
          </pre>
          <p className="text-xs text-[#57534E]">
            Setiap objek pada <span className="font-mono text-[#1C1917]">data.sources</span> otomatis menyertakan <span className="font-mono">id, name, slug, price, effective_price, is_preorder</span> agar widget storefront langsung merender link ke <span className="font-mono">/product/:slug</span>.
          </p>
        </div>
      </div>

      {/* FS Proxy Code & cURL */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Snippet Backend Full-Stack (Express Proxy)
            </h2>
            <button
              type="button"
              onClick={() => copyBlock('fs', fsBackendSnippet)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332] hover:underline cursor-pointer"
            >
              {copiedKey === 'fs' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'fs' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
          <pre className="overflow-auto rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-4 font-mono text-xs leading-relaxed text-[#1C1917]">
            {fsBackendSnippet}
          </pre>
        </div>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Uji Cepat via Terminal (cURL)
            </h2>
            <button
              type="button"
              onClick={() => copyBlock('curl', curlSnippet)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B4332] hover:underline cursor-pointer"
            >
              {copiedKey === 'curl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'curl' ? 'Tersalin' : 'Salin'}
            </button>
          </div>
          <pre className="overflow-auto rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-4 font-mono text-xs leading-relaxed text-[#1C1917]">
            {curlSnippet}
          </pre>
          <div className="border-t border-[#E7E2D8] pt-3 text-xs text-[#57534E] space-y-2">
            <p className="font-semibold text-[#1C1917]">Dokumentasi API Key &amp; Environment Variable (Untuk Tim FS):</p>
            <p>
              1. <span className="font-mono text-[#1C1917]">GEMINI_API_KEY</span>: Kunci autentikasi Gemini API yang dibuat di Google AI Studio (bukan key buatan custom). Wajib dipasang di <span className="font-mono">.env</span> sisi server AI (<span className="font-mono">AI-Service</span> / server ini), jangan ditaruh di kode frontend browser atau di-commit ke GitHub.
            </p>
            <p>
              2. <span className="font-mono text-[#1C1917]">RAG_API_URL</span>: URL server AI yang dipasang di <span className="font-mono">.env</span> repo <span className="font-mono">backend-gerai-muslim</span> agar <span className="font-mono">ragProxy.service.js</span> memanggil <span className="font-mono">GET /health</span>, <span className="font-mono">POST /chat</span>, dan <span className="font-mono">POST /sync-products</span> tanpa header API Key tambahan.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
