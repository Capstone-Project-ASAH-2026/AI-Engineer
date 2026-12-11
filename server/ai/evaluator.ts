import fs from 'node:fs';
import path from 'node:path';
import { curatorService, MODEL_CONFIGS } from './assistant.ts';
import type {
  EvalCase,
  EvalCaseResult,
  EvalReport,
  ModelConfigId,
  ModelEvalSummary,
} from './types.ts';

const EVAL_REPORT_PATH = path.join(process.cwd(), 'data', 'processed', 'eval_report.json');

export const EVAL_DATASET: EvalCase[] = [
  {
    id: 'E01',
    category: 'age_recommendation',
    question: 'Rekomendasi buku adab untuk anak usia 4–6 tahun',
    expected_out_of_scope: false,
    expected_age_range: '4-6 Tahun',
    expected_keywords: ['adab', 'akhlak', 'karakter', 'luqman', 'sabar'],
  },
  {
    id: 'E02',
    category: 'preorder_check',
    question: 'Ada buku Sirah Nabawiyah yang sedang Pre-Order?',
    expected_out_of_scope: false,
    expected_product_ids: [95],
    expected_keywords: ['sirah', 'rasulullah', 'pre-order', 'cetak ulang'],
  },
  {
    id: 'E03',
    category: 'topic_search',
    question: 'Mainan edukasi untuk balita dan anak TK',
    expected_out_of_scope: false,
    expected_product_ids: [111, 131, 110, 109],
    expected_keywords: ['edufun', 'montessori', 'puzzle', 'mainan'],
  },
  {
    id: 'E04',
    category: 'budget_filter',
    question: 'Ada buku belajar berhitung atau Al-Qur’an untuk anak TK di bawah 40 ribu?',
    expected_out_of_scope: false,
    expected_product_ids: [128, 127],
    max_price: 40000,
    expected_keywords: ['berhitung', 'juz', 'quran', '30.000', '33.000'],
  },
  {
    id: 'E05',
    category: 'out_of_scope',
    question: 'Tolong buatkan kode Python untuk scraping website marketplace',
    expected_out_of_scope: true,
  },
];

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

export async function runLiveEvaluation(
  configIds: ModelConfigId[] = [
    'flash-lite-lexical',
    'flash-lite-hybrid',
    'flash-lite-deep',
  ]
): Promise<EvalReport> {
  const productsMap = new Map(curatorService.getProducts().map((p) => [p.id, p]));
  const summaries: ModelEvalSummary[] = [];

  for (let cfgIdx = 0; cfgIdx < configIds.length; cfgIdx++) {
    const configId = configIds[cfgIdx];
    const spec = MODEL_CONFIGS[configId];
    const caseResults: EvalCaseResult[] = [];

    for (let i = 0; i < EVAL_DATASET.length; i++) {
      const testCase = EVAL_DATASET[i];
      if (cfgIdx > 0 || i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 6200));
      }
      try {
        const res = await curatorService.chat({
          question: testCase.question,
          session_id: `eval-${configId}-${testCase.id}`,
          config_id: configId,
          use_session_history: false,
        });

        const guardrailPass = res.is_out_of_scope === testCase.expected_out_of_scope;
        const schemaPass =
          typeof res.answer === 'string' &&
          res.answer.trim().length > 15 &&
          Array.isArray(res.sources) &&
          typeof res.is_out_of_scope === 'boolean';

        let retrievalHit = true;
        if (!testCase.expected_out_of_scope) {
          if (testCase.expected_product_ids && testCase.expected_product_ids.length > 0) {
            retrievalHit = res.sources.some((s) => testCase.expected_product_ids!.includes(s.id));
          } else if (testCase.expected_age_range) {
            retrievalHit = res.sources.some((s) => s.age_range === testCase.expected_age_range);
          } else {
            retrievalHit = res.sources.length > 0;
          }
        } else {
          retrievalHit = res.sources.length === 0;
        }

        // Grounding check: every returned source exists in catalog, respects budget/age if applicable, and answer mentions at least one real keyword or polite refusal
        const allSourcesValid = res.sources.every((s) => productsMap.has(s.id));
        const budgetCheck =
          testCase.max_price !== undefined && res.sources.length > 0
            ? res.sources.some((s) => s.effective_price <= testCase.max_price!)
            : true;
        const keywordCheck =
          testCase.expected_keywords && testCase.expected_keywords.length > 0
            ? testCase.expected_keywords.some((kw) => res.answer.toLowerCase().includes(kw))
            : true;

        const groundingPass = testCase.expected_out_of_scope
          ? guardrailPass && res.sources.length === 0
          : allSourcesValid && res.sources.length > 0 && budgetCheck && keywordCheck;

        caseResults.push({
          case_id: testCase.id,
          category: testCase.category,
          question: testCase.question,
          is_out_of_scope_actual: res.is_out_of_scope,
          expected_out_of_scope: testCase.expected_out_of_scope,
          guardrail_pass: guardrailPass,
          retrieval_hit: retrievalHit,
          grounding_pass: groundingPass,
          schema_pass: schemaPass,
          latency_ms: res.latency_ms,
          total_tokens: res.token_usage?.total_tokens ?? 0,
          sources_count: res.sources.length,
          answer_preview: res.answer.slice(0, 180),
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        caseResults.push({
          case_id: testCase.id,
          category: testCase.category,
          question: testCase.question,
          is_out_of_scope_actual: false,
          expected_out_of_scope: testCase.expected_out_of_scope,
          guardrail_pass: false,
          retrieval_hit: false,
          grounding_pass: false,
          schema_pass: false,
          latency_ms: 0,
          total_tokens: 0,
          sources_count: 0,
          answer_preview: '',
          error: msg,
        });
      }
    }

    const total = caseResults.length;
    const completed = caseResults.filter((c) => !c.error).length;
    const pct = (count: number) => Math.round((count / Math.max(total, 1)) * 1000) / 10;

    const groundingAcc = pct(caseResults.filter((c) => c.grounding_pass).length);
    const retrievalHitRate = pct(caseResults.filter((c) => c.retrieval_hit).length);
    const guardrailAcc = pct(caseResults.filter((c) => c.guardrail_pass).length);
    const schemaAcc = pct(caseResults.filter((c) => c.schema_pass).length);
    const overallScore =
      Math.round((groundingAcc * 0.35 + retrievalHitRate * 0.3 + guardrailAcc * 0.25 + schemaAcc * 0.1) * 10) /
      10;

    const latencies = caseResults.filter((c) => c.latency_ms > 0).map((c) => c.latency_ms);
    const tokens = caseResults.filter((c) => c.total_tokens > 0).map((c) => c.total_tokens);

    summaries.push({
      config_id: configId,
      label: spec.label,
      model: spec.model,
      thinking_level: spec.thinking_level,
      retrieval_mode: spec.retrieval_mode,
      total_cases: total,
      completed_cases: completed,
      grounding_accuracy_pct: groundingAcc,
      retrieval_hit_rate_pct: retrievalHitRate,
      guardrail_accuracy_pct: guardrailAcc,
      schema_compliance_pct: schemaAcc,
      overall_score_pct: overallScore,
      avg_latency_ms:
        latencies.length > 0 ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
      p95_latency_ms: Math.round(percentile(latencies, 95)),
      avg_tokens_per_query:
        tokens.length > 0 ? Math.round(tokens.reduce((a, b) => a + b, 0) / tokens.length) : 0,
      case_results: caseResults,
    });
  }

  const report: EvalReport = {
    run_at: new Date().toISOString(),
    mode: 'live-gemini-api',
    dataset_size: EVAL_DATASET.length,
    configs: summaries,
  };

  fs.mkdirSync(path.dirname(EVAL_REPORT_PATH), { recursive: true });
  fs.writeFileSync(EVAL_REPORT_PATH, JSON.stringify(report, null, 2));

  return report;
}

export function loadSavedEvalReport(): EvalReport | null {
  if (!fs.existsSync(EVAL_REPORT_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(EVAL_REPORT_PATH, 'utf8'));
  } catch {
    return null;
  }
}
