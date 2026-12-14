export type WorkspaceTab = 'curator' | 'preprocessing' | 'evaluation' | 'docs';

export type ModelConfigId =
  | 'flash-lite-lexical'
  | 'flash-lite-hybrid'
  | 'flash-lite-deep'
  | 'hydrogen-hybrid-low';

export type StockStatus = 'ready_stock' | 'preorder' | 'out_of_stock';

export interface AssistantSource {
  id: number;
  name: string;
  slug: string;
  price: number;
  effective_price: number;
  is_preorder: boolean;
  preorder_estimate?: string | null;
  stock: number;
  stock_status: StockStatus;
  publisher: string;
  age_range: string;
  book_format: string;
  category_name: string;
  image_url: string;
  relevance_score?: number;
}

export interface AssistantChatResponseData {
  answer: string;
  sources: AssistantSource[];
  is_out_of_scope: boolean;
  model_used: string;
  config_id: ModelConfigId;
  retrieved_count: number;
  latency_ms: number;
  token_usage?: {
    prompt_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
}

export interface ModelConfigSpec {
  id: ModelConfigId;
  label: string;
  model: string;
  thinking_level: string;
  retrieval_mode: string;
  top_k: number;
  description: string;
  recommended?: boolean;
}

export interface PreprocessedProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  category_name: string;
  publisher: string;
  age_range: string;
  book_format: string;
  price: number;
  discount_price: number | null;
  effective_price: number;
  discount_percent: number;
  stock: number;
  stock_status: StockStatus;
  is_preorder: boolean;
  preorder_estimate: string | null;
  clean_description: string;
  summary_text: string;
  keywords: string[];
  rag_document: string;
  raw_char_count: number;
  processed_char_count: number;
}

export interface PreprocessingReport {
  generated_at: string;
  source: string;
  total_categories: number;
  total_products: number;
  in_stock_count: number;
  preorder_count: number;
  out_of_stock_count: number;
  discounted_count: number;
  raw_total_chars: number;
  processed_rag_chars: number;
  avg_raw_chars: number;
  avg_processed_chars: number;
  compression_ratio_percent: number;
  age_distribution: Record<string, number>;
  format_distribution: Record<string, number>;
  category_distribution: Record<string, number>;
  top_keywords: Array<{ keyword: string; count: number }>;
}

export interface EvalCaseResult {
  case_id: string;
  category: string;
  question: string;
  is_out_of_scope_actual: boolean;
  expected_out_of_scope: boolean;
  guardrail_pass: boolean;
  retrieval_hit: boolean;
  grounding_pass: boolean;
  schema_pass: boolean;
  latency_ms: number;
  total_tokens: number;
  sources_count: number;
  answer_preview: string;
  error?: string;
}

export interface ModelEvalSummary {
  config_id: ModelConfigId;
  label: string;
  model: string;
  thinking_level: string;
  retrieval_mode: string;
  total_cases: number;
  completed_cases: number;
  grounding_accuracy_pct: number;
  retrieval_hit_rate_pct: number;
  guardrail_accuracy_pct: number;
  schema_compliance_pct: number;
  overall_score_pct: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  avg_tokens_per_query: number;
  case_results: EvalCaseResult[];
}

export interface EvalReport {
  run_at: string;
  mode: string;
  dataset_size: number;
  configs: ModelEvalSummary[];
}

export interface MlClassifierEntry {
  model_name: string;
  algorithm: string;
  accuracy_pct: number;
  macro_precision_pct: number;
  macro_recall_pct: number;
  macro_f1_pct: number;
  train_samples: number;
  test_samples: number;
  vocab_size: number;
}

export interface MlModelComparisonReport {
  trained_at: string;
  dataset_path: string;
  total_samples: number;
  class_distribution: Record<string, number>;
  split_ratio: string;
  winner_model: string;
  models: MlClassifierEntry[];
}

export interface HealthResponse {
  status: string;
  service: string;
  default_config: ModelConfigId;
  default_model: string;
  catalog_products: number;
  catalog_generated_at: string;
  gemini_api_configured: boolean;
}
