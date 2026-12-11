import type { PreprocessedProduct } from './types.ts';

export interface QueryIntent {
  tokens: string[];
  ageRange?: string;
  wantsPreorder: boolean;
  bookFormat?: string;
  publisher?: string;
  maxPrice?: number;
  categoryHint?: string;
}

export interface RetrievalHit {
  product: PreprocessedProduct;
  score: number;
  matchedSignals: string[];
}

const STOPWORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'buat',
  'dengan',
  'ada',
  'apa',
  'apakah',
  'saya',
  'aku',
  'kami',
  'kita',
  'mau',
  'cari',
  'mencari',
  'rekomendasi',
  'rekomendasikan',
  'tolong',
  'bantu',
  'dong',
  'kak',
  'min',
  'admin',
  'kurator',
  'buku',
  'anak',
  'usia',
  'umur',
  'tahun',
  'thn',
  'harga',
  'berapa',
  'sedang',
  'lagi',
  'bisa',
  'tidak',
  'gak',
  'enggak',
  'ya',
  'yg',
  'nya',
  'ini',
  'itu',
  'atau',
  'tentang',
  'mengenai',
  'dibawah',
  'bawah',
  'kurang',
  'maksimal',
  'max',
  'sekitar',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^'+|'+$/g, ''))
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

export function extractQueryIntent(query: string): QueryIntent {
  const q = query.toLowerCase();
  const tokens = tokenize(query);

  let ageRange: string | undefined;
  if (/\b(0-3|0–3|bayi|balita|batita|toddler|1\s*tahun|2\s*tahun|3\s*tahun)\b/.test(q)) {
    ageRange = '0-3 Tahun';
  } else if (/\b(4-6|4–6|paud|tk|prasekolah|4\s*tahun|5\s*tahun|6\s*tahun)\b/.test(q)) {
    ageRange = '4-6 Tahun';
  } else if (/\b(7-12|7–12|sd|sekolah dasar|7\s*tahun|8\s*tahun|9\s*tahun|10\s*tahun|11\s*tahun|12\s*tahun)\b/.test(q)) {
    ageRange = '7-12 Tahun';
  } else if (/\b(13\+|remaja|smp|sma|abg|13\s*tahun|14\s*tahun|15\s*tahun|16\s*tahun)\b/.test(q)) {
    ageRange = '13+ Tahun';
  } else if (/\b(parenting|orang\s*tua|ayah|bunda|ibu|guru|mendidik|pengasuhan)\b/.test(q)) {
    ageRange = 'Parenting & Umum';
  }

  const wantsPreorder = /\b(pre[-\s]?order|preorder|po\b|cetak ulang|inden)\b/.test(q);

  let bookFormat: string | undefined;
  if (/board\s*book/.test(q)) bookFormat = 'Board Book';
  else if (/pop[-\s]?up/.test(q)) bookFormat = 'Pop-Up Book';
  else if (/komik/.test(q)) bookFormat = 'Komik Edukasi';
  else if (/flash\s*card/.test(q)) bookFormat = 'Flashcard';
  else if (/poster/.test(q)) bookFormat = 'Poster Edukasi';
  else if (/mainan|puzzle|montessori|magnetic|balok/.test(q)) bookFormat = 'Mainan Edukasi';
  else if (/hardcover/.test(q)) bookFormat = 'Hardcover';
  else if (/buku saku/.test(q)) bookFormat = 'Buku Saku';
  else if (/softcover/.test(q)) bookFormat = 'Softcover';

  const knownPublishers = [
    'abunnada',
    'ahlan',
    'arasy',
    'bibo',
    'el hana',
    'erlangga',
    'gts',
    'namla',
    'pqs',
    'pinisi',
    'tasmim',
    'yaumi',
  ];
  const publisher = knownPublishers.find((pub) => q.includes(pub));

  let maxPrice: number | undefined;
  const rbMatch = q.match(/(?:di\s*bawah|kurang\s*dari|maks(?:imal)?|max|<|<=|budget|sekitar)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(?:rb|ribu|k)?/);
  if (rbMatch) {
    const rawNum = Number(rbMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(rawNum) && rawNum > 0) {
      maxPrice = rawNum < 1000 ? rawNum * 1000 : rawNum;
    }
  }

  let categoryHint: string | undefined;
  if (/sirah|nabi|rasul|sahabat/.test(q)) categoryHint = 'Kisah Islami & Sirah';
  else if (/adab|akhlak|karakter/.test(q)) categoryHint = 'Adab & Akhlak';
  else if (/tauhid|aqidah|akidah|iman|allah/.test(q)) categoryHint = 'Tauhid & Aqidah';
  else if (/quran|qur'an|iqro|doa|dzikir|shalat|ibadah|puasa|juz/.test(q)) categoryHint = "Al-Qur'an & Ibadah";
  else if (/arab|inggris|bilingual/.test(q)) categoryHint = 'Bahasa Arab & Asing';
  else if (/sains|ensiklopedia|matematika|calistung|coding|aktivitas|wipe clean/.test(q)) {
    categoryHint = 'Sains, Aktivitas & Pelajaran';
  } else if (/novel|komik|cerita/.test(q)) categoryHint = 'Komik, Novel & Bacaan Anak';
  else if (/mainan|montessori|puzzle|parenting|flashcard|poster/.test(q)) {
    categoryHint = 'Parenting & Mainan Edukasi';
  }

  return {
    tokens,
    ageRange,
    wantsPreorder,
    bookFormat,
    publisher,
    maxPrice,
    categoryHint,
  };
}

export class CatalogRetriever {
  private readonly products: PreprocessedProduct[];
  private readonly docFreq: Map<string, number>;
  private readonly docTokens: Map<number, Set<string>>;

  constructor(products: PreprocessedProduct[]) {
    this.products = products;
    this.docFreq = new Map();
    this.docTokens = new Map();

    for (const p of products) {
      const bag = new Set(
        tokenize(
          `${p.name} ${p.category_name} ${p.publisher} ${p.book_format} ${p.age_range} ${p.keywords.join(' ')} ${p.summary_text}`
        )
      );
      this.docTokens.set(p.id, bag);
      for (const tok of bag) {
        this.docFreq.set(tok, (this.docFreq.get(tok) ?? 0) + 1);
      }
    }
  }

  public retrieve(
    query: string,
    mode: 'lexical-top3' | 'hybrid-top6' | 'hybrid-top8'
  ): { hits: RetrievalHit[]; intent: QueryIntent } {
    const intent = extractQueryIntent(query);
    const topK = mode === 'lexical-top3' ? 3 : mode === 'hybrid-top6' ? 6 : 8;
    const isHybrid = mode !== 'lexical-top3';
    const N = Math.max(this.products.length, 1);

    const scored: RetrievalHit[] = this.products.map((p) => {
      const matchedSignals: string[] = [];
      let score = 0;

      const titleLower = p.name.toLowerCase();
      const fullLower = `${p.name} ${p.category_name} ${p.publisher} ${p.book_format} ${p.clean_description}`.toLowerCase();
      const bag = this.docTokens.get(p.id) ?? new Set<string>();

      // TF-IDF weighted lexical matching
      for (const tok of intent.tokens) {
        const df = this.docFreq.get(tok) ?? 1;
        const idf = Math.log(1 + N / df);
        if (titleLower.includes(tok)) {
          score += 2.6 * idf;
          matchedSignals.push(`judul:${tok}`);
        } else if (bag.has(tok)) {
          score += 1.4 * idf;
          matchedSignals.push(`token:${tok}`);
        } else if (fullLower.includes(tok)) {
          score += 0.9 * idf;
        }
      }

      if (isHybrid) {
        if (intent.ageRange && p.age_range === intent.ageRange) {
          score += 4.5;
          matchedSignals.push(`usia:${intent.ageRange}`);
        }
        if (intent.wantsPreorder && p.is_preorder) {
          score += 5.0;
          matchedSignals.push('status:pre-order');
        }
        if (intent.bookFormat && p.book_format.toLowerCase() === intent.bookFormat.toLowerCase()) {
          score += 4.0;
          matchedSignals.push(`format:${p.book_format}`);
        }
        if (intent.publisher && p.publisher.toLowerCase().includes(intent.publisher)) {
          score += 4.2;
          matchedSignals.push(`penerbit:${p.publisher}`);
        }
        if (intent.categoryHint && p.category_name === intent.categoryHint) {
          score += 3.2;
          matchedSignals.push(`kategori:${p.category_name}`);
        }
        if (intent.maxPrice !== undefined) {
          if (p.effective_price <= intent.maxPrice) {
            score += 2.4;
            matchedSignals.push(`budget<=${intent.maxPrice}`);
          } else {
            score -= 2.5;
          }
        }
        // Subtle preference for in-stock / featured products when scores tie
        if (p.stock_status === 'ready_stock') score += 0.6;
        else if (p.stock_status === 'out_of_stock') score -= 0.4;
        if (p.is_featured) score += 0.3;
      }

      return {
        product: p,
        score: Math.round(score * 100) / 100,
        matchedSignals: Array.from(new Set(matchedSignals)).slice(0, 5),
      };
    });

    const filtered = scored
      .filter((h) => h.score > 0.5)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    return { hits: filtered, intent };
  }
}
