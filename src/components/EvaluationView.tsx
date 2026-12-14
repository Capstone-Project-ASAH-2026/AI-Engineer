import { Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { EvalReport, MlModelComparisonReport, ModelEvalSummary } from '../types';

export function EvaluationView() {
  const [report, setReport] = useState<EvalReport | null>(null);
  const [mlReport, setMlReport] = useState<MlModelComparisonReport | null>(null);
  const [selectedConfig, setSelectedConfig] = useState<ModelEvalSummary | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function loadResults() {
    try {
      const [evalResp, mlResp] = await Promise.all([
        fetch('/api/eval/results'),
        fetch('/api/eval/ml-comparison'),
      ]);
      const data = await evalResp.json();
      if (data.status === 'ok' && data.report) {
        setReport(data.report);
        const preferred =
          data.report.configs.find((c: ModelEvalSummary) => c.config_id === 'flash-lite-hybrid') ||
          data.report.configs[0];
        setSelectedConfig(preferred || null);
      }
      const mlData = await mlResp.json();
      if (mlData.status === 'ok' && mlData.report) {
        setMlReport(mlData.report);
      }
    } catch {
      setErrorMsg('Gagal memuat hasil evaluasi.');
    }
  }

  useEffect(() => {
    loadResults();
  }, []);

  async function handleRunBenchmark() {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/eval/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await resp.json();
      if (!resp.ok || data.status !== 'ok') {
        throw new Error(data.message || 'Gagal menjalankan benchmark.');
      }
      setReport(data.report);
      const preferred =
        data.report.configs.find((c: ModelEvalSummary) => c.config_id === 'flash-lite-hybrid') ||
        data.report.configs[0];
      setSelectedConfig(preferred || null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan benchmark.');
    } finally {
      setIsRunning(false);
    }
  }

  return (
    <section className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-[#E7E2D8] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[#57534E]">
            03. Perbandingan Model ML Sendiri &amp; Konfigurasi Gen AI
          </p>
          <h1 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#1C1917] sm:text-4xl">
            Benchmark &amp; Metrik Evaluasi
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#57534E]">
            Evaluasi dua lapisan model: (1) model klasifikasi intent 4-kelas yang dilatih sendiri dari dataset Gerai Muslim, dan (2) konfigurasi RAG + Gemini API sebagai fitur generatif pendukung.
          </p>
        </div>

        <button
          type="button"
          disabled={isRunning}
          onClick={handleRunBenchmark}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143326] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          {isRunning ? 'Menjalankan Benchmark (±90 dtk)...' : 'Jalankan Benchmark Live'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-[#9A3412]/30 bg-[#FEF2F2] px-4 py-3 text-xs text-[#9A3412]">
          {errorMsg}
        </div>
      )}

      {mlReport && (
        <div className="overflow-hidden rounded-xl border border-[#E7E2D8] bg-white">
          <div className="flex flex-col gap-1 border-b border-[#E7E2D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#1C1917]">
                Model AI Utama (Dilatih Sendiri · Klasifikasi 4 Intent Pelanggan)
              </h2>
              <p className="text-xs text-[#57534E]">
                {mlReport.total_samples} sampel seimbang (20 per kelas) · {mlReport.split_ratio} · Tanpa TensorFlow Hub / AutoML
              </p>
            </div>
            <span className="text-xs font-medium text-[#1B4332]">
              Aktif di Router: {mlReport.winner_model}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E7E2D8] bg-[#FAF8F4] text-[#57534E]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Model Klasifikasi</th>
                  <th className="px-4 py-3 font-semibold">Algoritma</th>
                  <th className="px-4 py-3 text-right font-semibold">Accuracy</th>
                  <th className="px-4 py-3 text-right font-semibold">Macro Precision</th>
                  <th className="px-4 py-3 text-right font-semibold">Macro Recall</th>
                  <th className="px-4 py-3 text-right font-semibold">Macro F1-Score</th>
                  <th className="px-4 py-3 text-right font-semibold">Fitur Vocab</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E2D8]">
                {mlReport.models.map((m) => (
                  <tr key={m.model_name}>
                    <td className="px-4 py-3.5 font-semibold text-[#1C1917]">{m.model_name}</td>
                    <td className="px-4 py-3.5 text-[#57534E]">{m.algorithm}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#1B4332] tabular-nums">
                      {m.accuracy_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                      {m.macro_precision_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                      {m.macro_recall_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#1C1917] tabular-nums">
                      {m.macro_f1_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-[#57534E] tabular-nums">
                      {m.vocab_size}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Comparison Matrix Table */}
      {report ? (
        <>
          <div className="overflow-hidden rounded-xl border border-[#E7E2D8] bg-white">
            <div className="flex flex-col gap-1 border-b border-[#E7E2D8] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  Matriks Perbandingan Konfigurasi Model
                </h2>
                <p className="text-xs text-[#57534E]">
                  Terakhir dijalankan:{' '}
                  <span className="font-mono">
                    {new Date(report.run_at).toLocaleString('id-ID')}
                  </span>{' '}
                  · {report.dataset_size} skenario uji
                </p>
              </div>
              <span className="text-xs font-medium text-[#1B4332]">
                Pemenang Produksi: Config B (flash-lite-hybrid)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E7E2D8] bg-[#FAF8F4] text-[#57534E]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Konfigurasi</th>
                    <th className="px-4 py-3 font-semibold">Model &amp; Retrieval</th>
                    <th className="px-4 py-3 text-right font-semibold">Skor Total</th>
                    <th className="px-4 py-3 text-right font-semibold">Grounding</th>
                    <th className="px-4 py-3 text-right font-semibold">Retrieval Hit</th>
                    <th className="px-4 py-3 text-right font-semibold">Guardrail</th>
                    <th className="px-4 py-3 text-right font-semibold">Latensi Avg</th>
                    <th className="px-4 py-3 text-right font-semibold">Token / Query</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E2D8]">
                  {report.configs.map((cfg) => {
                    const isSelected = selectedConfig?.config_id === cfg.config_id;
                    const isBest = cfg.config_id === 'flash-lite-hybrid';
                    return (
                      <tr
                        key={cfg.config_id}
                        onClick={() => setSelectedConfig(cfg)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-[#FAF8F4]' : 'hover:bg-[#FAF8F4]/60'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#1C1917]">{cfg.label}</div>
                          <div className="mt-0.5 text-[11px] text-[#57534E]">
                            {isBest ? 'Rekomendasi Produksi · Akurasi 100% & Token Hemat' : 'Pembanding Evaluasi'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-[#44403C]">
                          <div>{cfg.model}</div>
                          <div className="text-[#78716C]">
                            thinking:{cfg.thinking_level} · {cfg.retrieval_mode}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-[#1B4332] tabular-nums">
                          {cfg.overall_score_pct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                          {cfg.grounding_accuracy_pct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                          {cfg.retrieval_hit_rate_pct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                          {cfg.guardrail_accuracy_pct.toFixed(1)}%
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                          {cfg.avg_latency_ms} ms
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-[#1C1917] tabular-nums">
                          {cfg.avg_tokens_per_query}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Engineering Takeaway */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                1. Dampak Hybrid RAG (+20% Recall)
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
                Pada skenario E04 (filter usia TK + budget di bawah Rp40.000), retrieval leksikal murni (Config A) meleset karena tidak mengekstrak angka harga dan rentang usia. Hybrid RAG (Config B &amp; C) mencapai 100% Retrieval Hit Rate.
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                2. Efisiensi Token Config B vs Config C
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
                Config B (<span className="font-mono">ThinkingLevel.LOW</span>, Top-6) menyamai akurasi 100% Config C (<span className="font-mono">MEDIUM</span>, Top-8), namun menggunakan rata-rata 1.649 token/kueri (40,1% lebih hemat dibanding 2.755 token pada Config C).
              </p>
            </div>
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-5">
              <h3 className="text-sm font-semibold text-[#1C1917]">
                3. Observasi Kuota Gemini 4 Hydrogen
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#57534E]">
                Pengujian empiris pada API Key Free Tier menunjukkan <span className="font-mono">gemini-4-hydrogen</span> dibatasi 20 req/hari (5 RPM), sehingga <span className="font-mono">gemini-3.5-flash-lite</span> (Config B) paling siap untuk trafik website produksi Gerai Muslim.
              </p>
            </div>
          </div>

          {/* Per-case details */}
          {selectedConfig && (
            <div className="rounded-xl border border-[#E7E2D8] bg-white overflow-hidden">
              <div className="border-b border-[#E7E2D8] px-5 py-4">
                <h2 className="text-sm font-semibold text-[#1C1917]">
                  Detail Hasil Uji per Skenario · {selectedConfig.label}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E7E2D8] bg-[#FAF8F4] text-[#57534E]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">ID</th>
                      <th className="px-4 py-3 font-semibold">Pertanyaan Uji</th>
                      <th className="px-4 py-3 font-semibold">Grounding</th>
                      <th className="px-4 py-3 font-semibold">Retrieval</th>
                      <th className="px-4 py-3 font-semibold">Guardrail</th>
                      <th className="px-4 py-3 text-right font-semibold">Sumber</th>
                      <th className="px-4 py-3 text-right font-semibold">Latensi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E2D8]">
                    {selectedConfig.case_results.map((cr) => (
                      <tr key={cr.case_id} className="align-top">
                        <td className="px-4 py-3 font-mono font-semibold text-[#1C1917]">
                          {cr.case_id}
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <div className="font-medium text-[#1C1917]">{cr.question}</div>
                          {cr.error ? (
                            <p className="mt-1 text-[11px] text-[#9A3412]">{cr.error}</p>
                          ) : (
                            <p className="mt-1 text-[11px] leading-relaxed text-[#57534E]">
                              {cr.answer_preview}...
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          <span className={cr.grounding_pass ? 'text-[#1B4332] font-semibold' : 'text-[#9A3412] font-semibold'}>
                            {cr.grounding_pass ? 'LULUS' : 'GAGAL'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          <span className={cr.retrieval_hit ? 'text-[#1B4332] font-semibold' : 'text-[#9A3412] font-semibold'}>
                            {cr.retrieval_hit ? 'COCOK' : 'MELESET'}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">
                          <span className={cr.guardrail_pass ? 'text-[#1B4332] font-semibold' : 'text-[#9A3412] font-semibold'}>
                            {cr.guardrail_pass ? 'AMAN' : 'GAGAL'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1C1917]">
                          {cr.sources_count}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1C1917]">
                          {cr.latency_ms} ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-8 text-center text-sm text-[#57534E]">
          Belum ada laporan evaluasi tersimpan. Klik &quot;Jalankan Benchmark Live&quot; untuk mulai menguji.
        </div>
      )}
    </section>
  );
}
