import 'dotenv/config';
import { runLiveEvaluation } from '../server/ai/evaluator.ts';

async function main() {
  console.log('Running Gerai Muslim AI Kurator multi-model benchmark...');
  const report = await runLiveEvaluation();
  console.log(
    JSON.stringify(
      report.configs.map((c) => ({
        config: c.config_id,
        model: c.model,
        thinking: c.thinking_level,
        retrieval: c.retrieval_mode,
        overall_score_pct: c.overall_score_pct,
        grounding_accuracy_pct: c.grounding_accuracy_pct,
        retrieval_hit_rate_pct: c.retrieval_hit_rate_pct,
        guardrail_accuracy_pct: c.guardrail_accuracy_pct,
        schema_compliance_pct: c.schema_compliance_pct,
        avg_latency_ms: c.avg_latency_ms,
        avg_tokens_per_query: c.avg_tokens_per_query,
      })),
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Eval failed:', err);
  process.exit(1);
});
