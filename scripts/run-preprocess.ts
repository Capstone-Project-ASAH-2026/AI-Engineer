import { preprocessCatalog } from '../server/ai/preprocess.ts';

const { products, report } = preprocessCatalog();
console.log('Preprocessing complete:', {
  total_products: products.length,
  in_stock: report.in_stock_count,
  preorder: report.preorder_count,
  out_of_stock: report.out_of_stock_count,
  raw_total_chars: report.raw_total_chars,
  processed_rag_chars: report.processed_rag_chars,
  compression_ratio_percent: report.compression_ratio_percent,
});
