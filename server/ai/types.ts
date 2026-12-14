export interface RawCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  product_count: number;
}

export interface RawProduct {
  id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  sku: string;
  publisher: string;
  age_range: string;
  book_format: string;
  price: number;
  discount_price: number | null;
  effective_price: number;
  stock: number;
  weight_gram: number;
  is_preorder: boolean;
  preorder_estimate: string | null;
  description: string;
  image_url: string;
  is_featured: boolean;
  created_at: string;
}

export type StockStatus = 'ready_stock' | 'preorder' | 'out_of_stock';

export interface PreprocessedProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  category_id: number;
  category_name: string;
  category_slug: string;
  publisher: string;
  age_range: string;
  age_group_tags: string[];
  book_format: string;
  price: number;
  discount_price: number | null;
  effective_price: number;
  discount_percent: number;
  stock: number;
  stock_status: StockStatus;
  is_preorder: boolean;
  preorder_estimate: string | null;
  weight_gram: number;
  is_featured: boolean;
  image_url: string;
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
  intent_prediction?: {
    intent: string;
    confidence: number;
    model: string;
  };
  token_usage?: {
    prompt_tokens: number;
    output_tokens: number;
    total_tokens: number;
  };
}

export type ModelConfigId =
  | 'flash-lite-lexical'
  | 'flash-lite-hybrid'
  | 'flash-lite-deep'
  | 'hydrogen-hybrid-low';

export interface ModelConfigSpec {
  id: ModelConfigId;
  label: string;
  model: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
  thinking_level: 'MINIMAL' | 'LOW' | 'MEDIUM';
  retrieval_mode: 'lexical-top3' | 'hybrid-top6' | 'hybrid-top8';
  top_k: number;
  description: string;
  recommended?: boolean;
}

export interface EvalCase {
  id: string;
  category: 'age_recommendation' | 'preorder_check' | 'topic_search' | 'budget_filter' | 'out_of_scope' | 'product_detail';
  question: string;
  expected_out_of_scope: boolean;
  expected_product_ids?: number[];
  expected_age_range?: string;
  expected_keywords?: string[];
  max_price?: number;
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
  mode: 'live-gemini-api';
  dataset_size: number;
  configs: ModelEvalSummary[];
}
