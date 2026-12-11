import fs from 'node:fs';
import path from 'node:path';
import type {
  PreprocessedProduct,
  PreprocessingReport,
  RawCategory,
  RawProduct,
  StockStatus,
} from './types.ts';

const ROOT_DIR = process.cwd();
const RAW_PRODUCTS_PATH = path.join(ROOT_DIR, 'data', 'raw', 'products.json');
const RAW_CATEGORIES_PATH = path.join(ROOT_DIR, 'data', 'raw', 'categories.json');
const PROCESSED_DIR = path.join(ROOT_DIR, 'data', 'processed');
const PROCESSED_CATALOG_PATH = path.join(PROCESSED_DIR, 'catalog_preprocessed.json');
const PROCESSED_CHUNKS_PATH = path.join(PROCESSED_DIR, 'catalog_chunks.jsonl');
const PREPROCESSING_REPORT_PATH = path.join(PROCESSED_DIR, 'preprocessing_report.json');

const DOMAIN_KEYWORDS = [
  'tauhid',
  'aqidah',
  'akidah',
  'adab',
  'akhlak',
  'sirah',
  'nabi',
  'rasulullah',
  'sahabat',
  'alquran',
  "al-qur'an",
  'quran',
  'juz amma',
  'iqro',
  'doa',
  'dzikir',
  'shalat',
  'fiqih',
  'ibadah',
  'puasa',
  'ramadhan',
  'bahasa arab',
  'bilingual',
  'board book',
  'wipe clean',
  'pop-up',
  'popup',
  'flashcard',
  'poster',
  'montessori',
  'puzzle',
  'mainan edukasi',
  'komik',
  'novel',
  'remaja',
  'parenting',
  'balita',
  'paud',
  'sains',
  'ensiklopedia',
  'aktivitas',
  'calistung',
  'matematika',
  'coding',
  'pre-order',
  'hardcover',
  'softcover',
];

const AGE_SYNONYM_MAP: Record<string, string[]> = {
  '0-3 Tahun': ['bayi', 'balita', 'batita', 'toddler', '1 tahun', '2 tahun', '3 tahun', '0-3 tahun'],
  '4-6 Tahun': ['paud', 'tk', 'prasekolah', '4 tahun', '5 tahun', '6 tahun', '4-6 tahun'],
  '7-12 Tahun': ['sd', 'anak sekolah', '7 tahun', '8 tahun', '9 tahun', '10 tahun', '11 tahun', '12 tahun', '7-12 tahun'],
  '13+ Tahun': ['smp', 'sma', 'remaja', 'dewasa muda', '13 tahun', '14 tahun', '15 tahun', '13+ tahun'],
  'Parenting & Umum': ['orang tua', 'ayah', 'bunda', 'ibu', 'guru', 'parenting', 'umum', 'keluarga'],
};

export function cleanText(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]*>/g, ' ') // Strip HTML tags if any
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[•\-o*]\s*/gm, '- ')
    .trim();
}

export function buildSummary(cleanDesc: string, maxLen = 360): string {
  if (!cleanDesc) return '';
  const singleLine = cleanDesc.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLen) return singleLine;
  const sliced = singleLine.slice(0, maxLen);
  const lastPeriod = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('! '), sliced.lastIndexOf(' '));
  return `${sliced.slice(0, lastPeriod > 180 ? lastPeriod : maxLen).trim()}...`;
}

export function resolveStockStatus(product: RawProduct): StockStatus {
  if (product.is_preorder) return 'preorder';
  if (product.stock > 0) return 'ready_stock';
  return 'out_of_stock';
}

export function extractKeywords(product: RawProduct, cleanDesc: string): string[] {
  const haystack = `${product.name} ${product.category_name} ${product.publisher} ${product.book_format} ${product.age_range} ${cleanDesc}`.toLowerCase();
  const found = new Set<string>();

  for (const kw of DOMAIN_KEYWORDS) {
    if (haystack.includes(kw)) {
      found.add(kw);
    }
  }

  const ageTags = AGE_SYNONYM_MAP[product.age_range] ?? [];
  for (const tag of ageTags.slice(0, 3)) {
    found.add(tag);
  }

  return Array.from(found);
}

export function formatIdr(value: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(Math.round(value))}`;
}

export function preprocessCatalog(
  rawProductsInput?: RawProduct[],
  rawCategoriesInput?: RawCategory[],
  sourceLabel = 'geraimuslim.sever.my.id/api/products'
): { products: PreprocessedProduct[]; report: PreprocessingReport } {
  const rawProducts: RawProduct[] =
    rawProductsInput ?? JSON.parse(fs.readFileSync(RAW_PRODUCTS_PATH, 'utf8'));
  const rawCategories: RawCategory[] =
    rawCategoriesInput ?? JSON.parse(fs.readFileSync(RAW_CATEGORIES_PATH, 'utf8'));

  const keywordCounter = new Map<string, number>();
  const ageDistribution: Record<string, number> = {};
  const formatDistribution: Record<string, number> = {};
  const categoryDistribution: Record<string, number> = {};

  let rawTotalChars = 0;
  let processedRagChars = 0;
  let inStockCount = 0;
  let preorderCount = 0;
  let outOfStockCount = 0;
  let discountedCount = 0;

  const products: PreprocessedProduct[] = rawProducts.map((p) => {
    const rawDesc = p.description || '';
    rawTotalChars += rawDesc.length + p.name.length;

    const cleanDesc = cleanText(rawDesc);
    const summaryText = buildSummary(cleanDesc, 340);
    const stockStatus = resolveStockStatus(p);

    if (stockStatus === 'ready_stock') inStockCount++;
    else if (stockStatus === 'preorder') preorderCount++;
    else outOfStockCount++;

    const effectivePrice = Number(p.effective_price || p.discount_price || p.price || 0);
    const basePrice = Number(p.price || effectivePrice);
    const discountPrice = p.discount_price && p.discount_price < basePrice ? Number(p.discount_price) : null;
    const discountPercent =
      discountPrice && basePrice > 0 ? Math.round(((basePrice - discountPrice) / basePrice) * 100) : 0;

    if (discountPrice) discountedCount++;

    const ageGroupTags = AGE_SYNONYM_MAP[p.age_range] ?? [p.age_range.toLowerCase()];
    const keywords = extractKeywords(p, cleanDesc);

    for (const kw of keywords) {
      keywordCounter.set(kw, (keywordCounter.get(kw) ?? 0) + 1);
    }

    ageDistribution[p.age_range] = (ageDistribution[p.age_range] ?? 0) + 1;
    formatDistribution[p.book_format] = (formatDistribution[p.book_format] ?? 0) + 1;
    categoryDistribution[p.category_name] = (categoryDistribution[p.category_name] ?? 0) + 1;

    const statusLabel =
      stockStatus === 'preorder'
        ? `Pre-Order${p.preorder_estimate ? ` (${p.preorder_estimate})` : ''}`
        : stockStatus === 'ready_stock'
          ? `Ready Stok (${p.stock} pcs)`
          : 'Stok Habis';

    const priceLabel = discountPrice
      ? `${formatIdr(effectivePrice)} (diskon ${discountPercent}% dari ${formatIdr(basePrice)})`
      : formatIdr(effectivePrice);

    const ragDocument = [
      `[ID:${p.id}] ${p.name}`,
      `Kategori: ${p.category_name} | Penerbit: ${p.publisher} | Format: ${p.book_format} | Usia: ${p.age_range}`,
      `Harga: ${priceLabel} | Status: ${statusLabel} | SKU: ${p.sku}`,
      `Ringkasan: ${summaryText}`,
    ].join('\n');

    processedRagChars += ragDocument.length;

    return {
      id: p.id,
      name: p.name.trim(),
      slug: p.slug,
      sku: p.sku,
      category_id: p.category_id,
      category_name: p.category_name,
      category_slug: p.category_slug,
      publisher: p.publisher,
      age_range: p.age_range,
      age_group_tags: ageGroupTags,
      book_format: p.book_format,
      price: basePrice,
      discount_price: discountPrice,
      effective_price: effectivePrice,
      discount_percent: discountPercent,
      stock: p.stock,
      stock_status: stockStatus,
      is_preorder: Boolean(p.is_preorder),
      preorder_estimate: p.preorder_estimate,
      weight_gram: p.weight_gram > 10000 ? Math.round(p.weight_gram / 100) : p.weight_gram,
      is_featured: Boolean(p.is_featured),
      image_url: p.image_url,
      clean_description: cleanDesc,
      summary_text: summaryText,
      keywords,
      rag_document: ragDocument,
      raw_char_count: rawDesc.length + p.name.length,
      processed_char_count: ragDocument.length,
    };
  });

  const topKeywords = Array.from(keywordCounter.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([keyword, count]) => ({ keyword, count }));

  const totalProducts = products.length;
  const compressionRatioPercent =
    rawTotalChars > 0 ? Math.round(((rawTotalChars - processedRagChars) / rawTotalChars) * 1000) / 10 : 0;

  const report: PreprocessingReport = {
    generated_at: new Date().toISOString(),
    source: sourceLabel,
    total_categories: rawCategories.length,
    total_products: totalProducts,
    in_stock_count: inStockCount,
    preorder_count: preorderCount,
    out_of_stock_count: outOfStockCount,
    discounted_count: discountedCount,
    raw_total_chars: rawTotalChars,
    processed_rag_chars: processedRagChars,
    avg_raw_chars: totalProducts > 0 ? Math.round(rawTotalChars / totalProducts) : 0,
    avg_processed_chars: totalProducts > 0 ? Math.round(processedRagChars / totalProducts) : 0,
    compression_ratio_percent: compressionRatioPercent,
    age_distribution: ageDistribution,
    format_distribution: formatDistribution,
    category_distribution: categoryDistribution,
    top_keywords: topKeywords,
  };

  fs.mkdirSync(PROCESSED_DIR, { recursive: true });
  fs.writeFileSync(PROCESSED_CATALOG_PATH, JSON.stringify(products, null, 2));
  fs.writeFileSync(
    PROCESSED_CHUNKS_PATH,
    products
      .map((p) =>
        JSON.stringify({
          id: p.id,
          name: p.name,
          category: p.category_name,
          age_range: p.age_range,
          book_format: p.book_format,
          publisher: p.publisher,
          effective_price: p.effective_price,
          stock_status: p.stock_status,
          keywords: p.keywords,
          text: p.rag_document,
        })
      )
      .join('\n')
  );
  fs.writeFileSync(PREPROCESSING_REPORT_PATH, JSON.stringify(report, null, 2));

  return { products, report };
}

export function loadPreprocessedCatalog(): {
  products: PreprocessedProduct[];
  report: PreprocessingReport;
} {
  if (fs.existsSync(PROCESSED_CATALOG_PATH) && fs.existsSync(PREPROCESSING_REPORT_PATH)) {
    const products: PreprocessedProduct[] = JSON.parse(fs.readFileSync(PROCESSED_CATALOG_PATH, 'utf8'));
    const report: PreprocessingReport = JSON.parse(fs.readFileSync(PREPROCESSING_REPORT_PATH, 'utf8'));
    return { products, report };
  }
  return preprocessCatalog();
}
