import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { customIntentClassifier } from './customClassifier.ts';
import { loadPreprocessedCatalog } from './preprocess.ts';
import { CatalogRetriever, type RetrievalHit } from './retriever.ts';
import type {
  AssistantChatResponseData,
  AssistantSource,
  ModelConfigId,
  ModelConfigSpec,
  PreprocessedProduct,
} from './types.ts';

export const MODEL_CONFIGS: Record<ModelConfigId, ModelConfigSpec> = {
  'flash-lite-lexical': {
    id: 'flash-lite-lexical',
    label: 'Config A · Flash Lite + Lexical Top-3',
    model: 'gemini-3.5-flash-lite',
    thinking_level: 'MINIMAL',
    retrieval_mode: 'lexical-top3',
    top_k: 3,
    description:
      'Baseline ringan menggunakan gemini-3.5-flash-lite (ThinkingLevel.MINIMAL) dengan retrieval leksikal 3 produk.',
  },
  'flash-lite-hybrid': {
    id: 'flash-lite-hybrid',
    label: 'Config B · Flash Lite + Hybrid Top-6 (Production)',
    model: 'gemini-3.5-flash-lite',
    thinking_level: 'LOW',
    retrieval_mode: 'hybrid-top6',
    top_k: 6,
    description:
      'Konfigurasi produksi utama untuk trafik tinggi: gemini-3.5-flash-lite (ThinkingLevel.LOW) + Hybrid Weighted RAG 6 produk dengan filter usia, format, pre-order, dan budget.',
    recommended: true,
  },
  'flash-lite-deep': {
    id: 'flash-lite-deep',
    label: 'Config C · Flash Lite + Hybrid Top-8 (Deep)',
    model: 'gemini-3.5-flash-lite',
    thinking_level: 'MEDIUM',
    retrieval_mode: 'hybrid-top8',
    top_k: 8,
    description:
      'Penalaran lebih dalam menggunakan gemini-3.5-flash-lite (ThinkingLevel.MEDIUM) + Hybrid RAG 8 produk untuk kueri multi-kriteria.',
  },
  'hydrogen-hybrid-low': {
    id: 'hydrogen-hybrid-low',
    label: 'Config D · Gemini 4 Hydrogen + Hybrid Top-6',
    model: 'gemini-4-hydrogen',
    thinking_level: 'LOW',
    retrieval_mode: 'hybrid-top6',
    top_k: 6,
    description:
      'Model generasi terbaru gemini-4-hydrogen (ThinkingLevel.LOW) + Hybrid RAG 6 produk (catatan: Free Tier dibatasi 20 req/hari & 5 RPM).',
  },
};

export const DEFAULT_CONFIG_ID: ModelConfigId = 'flash-lite-hybrid';

const SYSTEM_INSTRUCTION = `Kamu adalah "Kurator Buku Gerai Muslim", asisten belanja resmi Toko Buku Anak Islami & Edukasi Gerai Muslim (Depok).

ATURAN KETAT:
1. Jawab pertanyaan pelanggan HANYA berdasarkan daftar "KONTEKS KATALOG GERAI MUSLIM" yang diberikan pada prompt.
2. JANGAN pernah mengarang judul buku, harga, status stok, atau penerbit yang tidak ada di konteks katalog.
3. Gunakan Bahasa Indonesia yang hangat, sopan, ringkas, mudah dibaca orang tua/guru, serta cantumkan nama produk, harga (format Rp), dan status (Ready Stok / Pre-Order / Stok Habis) bila merekomendasikan produk.
4. Jika produk berstatus Pre-Order, sebutkan estimasi kirimnya bila tersedia di konteks.
5. Jika pertanyaan di luar topik Gerai Muslim (misalnya koding, politik, resep masakan umum, matematika umum tanpa konteks buku, diagnosis medis, atau topik non-belanja buku/edukasi/parenting Islami), set "is_out_of_scope": true, kosongkan "recommended_product_ids": [], dan tolak dengan sopan sambil mengarahkan kembali ke konsultasi buku atau mainan edukasi Gerai Muslim.
6. Jika pertanyaan masih terkait buku/mainan edukasi namun tidak ada produk yang cocok di konteks katalog yang diberikan, sarankan dengan jujur untuk melihat katalog lengkap atau menghubungi WhatsApp Admin Gerai Muslim (0898-5000-372), dan jangan mengarang produk.
7. Pada "recommended_product_ids", hanya isi dengan angka ID produk yang benar-benar ada di KONTEKS KATALOG dan relevan dengan jawabanmu (maksimal 4 ID).`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    answer: {
      type: Type.STRING,
      description: 'Jawaban ramah dan informatif dari Kurator Buku Gerai Muslim dalam Bahasa Indonesia.',
    },
    recommended_product_ids: {
      type: Type.ARRAY,
      items: { type: Type.INTEGER },
      description: 'Daftar ID produk dari konteks katalog yang direkomendasikan (maksimal 4).',
    },
    is_out_of_scope: {
      type: Type.BOOLEAN,
      description: 'True jika pertanyaan di luar lingkup belanja buku/edukasi/parenting Islami Gerai Muslim.',
    },
  },
  required: ['answer', 'recommended_product_ids', 'is_out_of_scope'],
};

interface SessionTurn {
  role: 'user' | 'assistant';
  text: string;
}

class GeminiCuratorService {
  private products: PreprocessedProduct[] = [];
  private retriever!: CatalogRetriever;
  private sessions = new Map<string, SessionTurn[]>();
  private aiClient: GoogleGenAI | null = null;

  constructor() {
    this.reloadCatalog();
  }

  public reloadCatalog(): { total: number } {
    const { products } = loadPreprocessedCatalog();
    this.products = products;
    this.retriever = new CatalogRetriever(products);
    return { total: products.length };
  }

  public getProducts(): PreprocessedProduct[] {
    return this.products;
  }

  public getRetriever(): CatalogRetriever {
    return this.retriever;
  }

  private getClient(): GoogleGenAI {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      throw new Error(
        'GEMINI_API_KEY belum dikonfigurasi pada environment server. Silakan atur di Settings > Secrets.'
      );
    }
    if (!this.aiClient) {
      this.aiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return this.aiClient;
  }

  private toSource(product: PreprocessedProduct, relevanceScore?: number): AssistantSource {
    return {
      id: product.id,
      name: product.name,
      slug: product.slug,
      price: product.price,
      effective_price: product.effective_price,
      is_preorder: product.is_preorder,
      preorder_estimate: product.preorder_estimate,
      stock: product.stock,
      stock_status: product.stock_status,
      publisher: product.publisher,
      age_range: product.age_range,
      book_format: product.book_format,
      category_name: product.category_name,
      image_url: product.image_url,
      relevance_score: relevanceScore,
    };
  }

  private mapThinkingLevel(level: ModelConfigSpec['thinking_level']): ThinkingLevel {
    switch (level) {
      case 'MINIMAL':
        return ThinkingLevel.MINIMAL;
      case 'LOW':
        return ThinkingLevel.LOW;
      case 'MEDIUM':
        return ThinkingLevel.MEDIUM;
    }
  }

  private async callWithRetry<T>(fn: () => Promise<T>, maxAttempts = 4): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient = msg.includes('503') || msg.includes('UNAVAILABLE');
        if (!isTransient || attempt === maxAttempts) break;
        await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
      }
    }
    throw lastError;
  }

  public async chat(params: {
    question: string;
    session_id?: string;
    config_id?: ModelConfigId;
    use_session_history?: boolean;
  }): Promise<AssistantChatResponseData> {
    const startedAt = Date.now();
    const question = params.question.trim();
    const sessionId = params.session_id?.trim() || 'web-guest';
    const configId: ModelConfigId =
      params.config_id && params.config_id in MODEL_CONFIGS ? params.config_id : DEFAULT_CONFIG_ID;
    const spec = MODEL_CONFIGS[configId];

    const intentPred = customIntentClassifier.classify(question);
    const { hits, intent } = this.retriever.retrieve(question, spec.retrieval_mode);

    const contextBlock =
      hits.length > 0
        ? hits.map((h: RetrievalHit) => h.product.rag_document).join('\n\n---\n\n')
        : '(Tidak ada produk yang cocok ditemukan pada indeks katalog untuk kueri ini.)';

    const historyTurns =
      params.use_session_history !== false ? (this.sessions.get(sessionId) ?? []).slice(-4) : [];

    const historyBlock =
      historyTurns.length > 0
        ? `\nRIWAYAT PERCAKAPAN SINGKAT:\n${historyTurns
            .map((t) => `${t.role === 'user' ? 'Pelanggan' : 'Kurator'}: ${t.text}`)
            .join('\n')}\n`
        : '';

    const intentHintParts: string[] = [
      `Klasifikasi Intent ML Sendiri: ${intentPred.intent} (confidence ${intentPred.confidence})`,
    ];
    if (intent.ageRange) intentHintParts.push(`Target usia terdeteksi: ${intent.ageRange}`);
    if (intent.wantsPreorder) intentHintParts.push('Pelanggan menanyakan produk Pre-Order');
    if (intent.bookFormat) intentHintParts.push(`Format terdeteksi: ${intent.bookFormat}`);
    if (intent.maxPrice) intentHintParts.push(`Batas budget terdeteksi: Rp${intent.maxPrice.toLocaleString('id-ID')}`);

    const prompt = [
      'KONTEKS KATALOG GERAI MUSLIM (TERVERIFIKASI):',
      contextBlock,
      historyBlock,
      intentHintParts.length > 0 ? `SINYAL PENCARIAN: ${intentHintParts.join(' | ')}` : '',
      `PERTANYAAN PELANGGAN: "${question}"`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const ai = this.getClient();

    const response = await this.callWithRetry(() =>
      ai.models.generateContent({
        model: spec.model,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          thinkingConfig: {
            thinkingLevel: this.mapThinkingLevel(spec.thinking_level),
          },
        },
      })
    );

    const rawText = (response.text ?? '{}').trim();
    let parsed: {
      answer?: string;
      recommended_product_ids?: number[];
      is_out_of_scope?: boolean;
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        answer: rawText || 'Maaf, saya belum dapat memproses pertanyaan tersebut saat ini.',
        recommended_product_ids: [],
        is_out_of_scope: false,
      };
    }

    const isOutOfScope = Boolean(parsed.is_out_of_scope);
    const retrievedMap = new Map(hits.map((h) => [h.product.id, h]));

    // Anti-hallucination guard: only keep IDs that actually exist in retrieved context
    const validIds = Array.isArray(parsed.recommended_product_ids)
      ? parsed.recommended_product_ids.filter((id) => typeof id === 'number' && retrievedMap.has(id)).slice(0, 4)
      : [];

    let sources: AssistantSource[] = [];
    if (!isOutOfScope) {
      sources = validIds
        .map((id) => {
          const hit = retrievedMap.get(id)!;
          return this.toSource(hit.product, hit.score);
        })
        .filter(Boolean);
    }

    const answerText =
      (parsed.answer ?? '').trim() ||
      'Maaf, silakan tuliskan ulang kebutuhan buku atau usia anak agar saya bisa bantu carikan dari katalog Gerai Muslim.';

    if (params.use_session_history !== false) {
      const updated = [...(this.sessions.get(sessionId) ?? []), { role: 'user' as const, text: question }, { role: 'assistant' as const, text: answerText }].slice(-6);
      this.sessions.set(sessionId, updated);
    }

    const latencyMs = Date.now() - startedAt;
    const usage = response.usageMetadata;

    return {
      answer: answerText,
      sources,
      is_out_of_scope: isOutOfScope,
      model_used: spec.model,
      config_id: spec.id,
      retrieved_count: hits.length,
      latency_ms: latencyMs,
      intent_prediction: {
        intent: intentPred.intent,
        confidence: intentPred.confidence,
        model: intentPred.model,
      },
      token_usage: usage
        ? {
            prompt_tokens: usage.promptTokenCount ?? 0,
            output_tokens: usage.candidatesTokenCount ?? 0,
            total_tokens: usage.totalTokenCount ?? 0,
          }
        : undefined,
    };
  }
}

export const curatorService = new GeminiCuratorService();
