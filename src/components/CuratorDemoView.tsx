import { ArrowUpRight, RotateCcw, Send } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AssistantChatResponseData,
  AssistantSource,
  ModelConfigId,
  ModelConfigSpec,
} from '../types';

interface CuratorDemoViewProps {
  configs: ModelConfigSpec[];
  defaultConfigId: ModelConfigId;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: AssistantSource[];
  isOutOfScope?: boolean;
  meta?: {
    model: string;
    configId: string;
    latencyMs: number;
    tokens?: number;
    retrievedCount: number;
  };
  rawPayload?: AssistantChatResponseData;
  isError?: boolean;
}

const POPULAR_QUESTIONS = [
  'Rekomendasi buku adab untuk anak usia 4–6 tahun',
  'Ada buku Sirah Nabawiyah yang sedang Pre-Order?',
  'Mainan edukasi untuk balita dan anak TK',
  'Buku belajar berhitung atau Al-Qur’an di bawah 40 ribu',
  'Buatkan script Python untuk scraping web',
];

const INITIAL_MESSAGE: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: 'Assalamualaikum! Mau cari buku untuk anak usia berapa, atau lagi mencari judul tertentu? Saya bantu cekkan langsung dari 117 produk rak katalog Gerai Muslim.',
};

function formatIdr(value: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(Math.round(value))}`;
}

function formatStockLabel(source: AssistantSource): string {
  if (source.is_preorder) {
    return source.preorder_estimate
      ? `Pre-Order (${source.preorder_estimate})`
      : 'Pre-Order';
  }
  if (source.stock > 0) return `Ready Stok (${source.stock})`;
  return 'Stok Habis';
}

export function CuratorDemoView({ configs, defaultConfigId }: CuratorDemoViewProps) {
  const [selectedConfig, setSelectedConfig] = useState<ModelConfigId>(defaultConfigId);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState(() => `ae-demo-${Date.now()}`);
  const [inspectedPayload, setInspectedPayload] = useState<AssistantChatResponseData | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  async function sendQuestion(rawText: string) {
    const question = rawText.trim();
    if (!question || isLoading) return;

    setInput('');
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: question,
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const resp = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          session_id: sessionId,
          config_id: selectedConfig,
        }),
      });

      const body = await resp.json();
      if (!resp.ok || body.status !== 'ok') {
        throw new Error(body.message || 'Gagal menghubungi API Kurator Buku.');
      }

      const data: AssistantChatResponseData = body.data;
      setInspectedPayload(data);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          sources: data.sources,
          isOutOfScope: data.is_out_of_scope,
          meta: {
            model: data.model_used,
            configId: data.config_id,
            latencyMs: data.latency_ms,
            tokens: data.token_usage?.total_tokens,
            retrievedCount: data.retrieved_count,
          },
          rawPayload: data,
        },
      ]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses permintaan.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function handleReset() {
    setMessages([INITIAL_MESSAGE]);
    setInspectedPayload(null);
    setSessionId(`ae-demo-${Date.now()}`);
  }

  const activeConfigSpec = configs.find((c) => c.id === selectedConfig);

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-3 border-b border-[#E7E2D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#57534E]">
            01. Pengujian Langsung Fitur Storefront · geraimuslim.sever.my.id
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
            Tanya Kurator Buku Gerai Muslim
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            Simulasi langsung endpoint <span className="font-mono text-xs text-[#1C1917]">POST /api/assistant/chat</span> menggunakan data katalog terpreprocessing (117 produk) dan Gemini API dengan proteksi anti-halusinasi.
          </p>
        </div>

        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-2 self-start rounded-lg border border-[#D6CFC2] bg-white px-4 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F3EFE6] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Sesi Chat
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Interactive Chat Window matching Gerai Muslim storefront */}
        <div className="lg:col-span-7 flex flex-col overflow-hidden rounded-xl border border-[#E7E2D8] bg-white">
          <div className="flex items-center justify-between border-b border-[#E7E2D8] bg-[#1B4332] px-5 py-4 text-white">
            <div>
              <h2 className="text-sm font-semibold">Kurator Buku Gerai Muslim</h2>
              <p className="text-xs text-white/75">
                Bantu pilih bacaan Islami, board book, &amp; mainan edukasi sesuai usia anak
              </p>
            </div>
            <span className="font-mono text-xs text-white/80 tabular-nums whitespace-nowrap shrink-0">
              117 produk aktif
            </span>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto bg-[#FAF8F4] p-5 min-h-[420px] max-h-[540px]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#1B4332] text-white'
                      : msg.isError
                        ? 'border border-[#9A3412]/30 bg-[#FEF2F2] text-[#9A3412]'
                        : 'border border-[#E7E2D8] bg-white text-[#1C1917]'
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.text}</p>

                  {msg.isOutOfScope && (
                    <p className="mt-2.5 border-t border-[#E7E2D8] pt-2 text-xs font-medium text-[#9A3412]">
                      Guardrail aktif · Pertanyaan terdeteksi di luar lingkup katalog Gerai Muslim
                    </p>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-[#E7E2D8] pt-3">
                      <p className="text-xs font-semibold text-[#57534E]">
                        Buku Terkait di Katalog ({msg.sources.length})
                      </p>
                      <div className="space-y-2">
                        {msg.sources.map((src) => (
                          <a
                            key={src.id}
                            href={`https://geraimuslim.sever.my.id/product/${src.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-start justify-between gap-3 rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] px-3 py-2.5 transition-colors hover:border-[#1B4332]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#1C1917]">
                                {src.name}
                              </p>
                              <p className="mt-0.5 text-xs text-[#57534E]">
                                {src.publisher} · {src.age_range} · {formatStockLabel(src)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono text-xs font-semibold text-[#1B4332] tabular-nums">
                                {formatIdr(src.effective_price)}
                              </span>
                              <ArrowUpRight className="h-3.5 w-3.5 text-[#57534E]" />
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {msg.meta && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-[#E7E2D8] pt-2 font-mono text-[11px] text-[#78716C] tabular-nums">
                      <span>{msg.meta.model}</span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.meta.latencyMs} ms</span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.meta.retrievedCount} konteks RAG</span>
                      {msg.meta.tokens !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{msg.meta.tokens} token</span>
                        </>
                      )}
                      {msg.rawPayload && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => setInspectedPayload(msg.rawPayload!)}
                            className="font-sans text-[11px] font-semibold text-[#1B4332] hover:underline cursor-pointer"
                          >
                            Lihat JSON
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-[#E7E2D8] bg-white px-4 py-3 text-xs text-[#57534E]">
                  Sedang mengecek rak katalog &amp; menyusun rekomendasi kurator...
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          <div className="border-t border-[#E7E2D8] bg-white p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {POPULAR_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isLoading}
                  onClick={() => sendQuestion(q)}
                  className="rounded-md border border-[#E7E2D8] bg-[#FAF8F4] px-2.5 py-1.5 text-left text-xs text-[#44403C] transition-colors hover:border-[#1B4332] hover:text-[#1C1917] disabled:opacity-50 cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendQuestion(input);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={500}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tanya usia anak, topik buku, pre-order, atau batas harga..."
                className="flex-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-3.5 py-2.5 text-sm text-[#1C1917] placeholder:text-[#78716C] focus:border-[#1B4332] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading || !input.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#143326] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                Kirim
              </button>
            </form>
          </div>
        </div>

        {/* Right: Model Config Switcher + Live JSON Response Inspector */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <h2 className="text-sm font-semibold text-[#1C1917]">
              Konfigurasi Model &amp; Strategi RAG
            </h2>
            <p className="mt-1 text-xs text-[#57534E]">
              Pilih konfigurasi untuk membandingkan gaya jawaban, cakupan retrieval, dan latensi secara langsung.
            </p>

            <div className="mt-4 space-y-2.5">
              {configs.map((cfg) => {
                const active = cfg.id === selectedConfig;
                return (
                  <button
                    key={cfg.id}
                    type="button"
                    onClick={() => setSelectedConfig(cfg.id)}
                    className={`w-full rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1B4332] bg-[#FAF8F4]'
                        : 'border-[#E7E2D8] bg-white hover:border-[#D6CFC2]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1917]">
                        {cfg.label}
                      </span>
                      {cfg.recommended && (
                        <span className="text-[11px] font-semibold text-[#1B4332] whitespace-nowrap shrink-0">
                          Rekomendasi
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#57534E]">
                      {cfg.model} · thinking:{cfg.thinking_level} · {cfg.retrieval_mode}
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#57534E]">
                      {cfg.description}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeConfigSpec && (
              <div className="mt-4 border-t border-[#E7E2D8] pt-3 text-xs text-[#57534E]">
                Konfigurasi aktif: <span className="font-mono text-[#1C1917]">{activeConfigSpec.id}</span>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#1C1917]">
                Inspektor Payload JSON untuk Tim FS
              </h2>
              <span className="font-mono text-[11px] text-[#57534E]">
                status: &quot;ok&quot;
              </span>
            </div>
            <p className="mt-1 text-xs text-[#57534E]">
              Struktur persis yang diterima frontend website dari <span className="font-mono">POST /api/assistant/chat</span>.
            </p>
            <pre className="mt-3 max-h-[260px] overflow-auto rounded-lg border border-[#E7E2D8] bg-[#FAF8F4] p-3.5 font-mono text-[11px] leading-relaxed text-[#1C1917]">
              {JSON.stringify(
                inspectedPayload
                  ? { status: 'ok', data: inspectedPayload }
                  : {
                      status: 'ok',
                      data: {
                        answer: '(Kirim pertanyaan untuk melihat payload asli Gemini...)',
                        sources: [
                          {
                            id: 95,
                            name: 'The Journey Of Rasulullah Muhammad Ahlan Sirah Nabawiyah',
                            slug: '...',
                            price: 115000,
                            effective_price: 115000,
                            is_preorder: true,
                            preorder_estimate: 'cetak ulang ke-3',
                          },
                        ],
                        is_out_of_scope: false,
                      },
                    },
                null,
                2
              )}
            </pre>
          </div>
        </div>
      </div>
    </section>
  );
}
