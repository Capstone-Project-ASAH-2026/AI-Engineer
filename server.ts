import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { curatorService, DEFAULT_CONFIG_ID, MODEL_CONFIGS } from './server/ai/assistant.ts';
import { customIntentClassifier } from './server/ai/customClassifier.ts';
import { EVAL_DATASET, loadSavedEvalReport, runLiveEvaluation } from './server/ai/evaluator.ts';
import { loadPreprocessedCatalog, preprocessCatalog } from './server/ai/preprocess.ts';
import type { ModelConfigId, RawCategory, RawProduct } from './server/ai/types.ts';

const PORT =
  process.env.NODE_ENV === 'production' ? Number(process.env.PORT) || 3000 : 3000;
const MAX_QUESTION_LENGTH = 500;

async function startServer() {
  const app = express();

  app.use(
    cors({
      origin: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // 0. Exact compatibility routes for Capstone-Project-ASAH-2026/backend-gerai-muslim (ragProxy.service.js -> RAG_API_URL)
  app.get('/health', (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      status: hasKey ? 'ok' : 'degraded',
      service: 'ai-service',
      model: MODEL_CONFIGS[DEFAULT_CONFIG_ID].model,
    });
  });

  app.post('/chat', async (req, res) => {
    try {
      const body = req.body ?? {};
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > MAX_QUESTION_LENGTH) {
        res.status(400).json({
          detail: `Pertanyaan wajib diisi (1-${MAX_QUESTION_LENGTH} karakter).`,
        });
        return;
      }
      const sessionId = typeof body.session_id === 'string' && body.session_id.trim() ? body.session_id.trim() : 'web-guest';
      const requestedConfig =
        typeof body.config_id === 'string' && body.config_id in MODEL_CONFIGS
          ? (body.config_id as ModelConfigId)
          : DEFAULT_CONFIG_ID;

      const data = await curatorService.chat({
        question,
        session_id: sessionId,
        config_id: requestedConfig,
      });

      res.json({
        answer: data.answer,
        is_out_of_scope: data.is_out_of_scope,
        sources: data.sources,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Layanan AI Kurator sedang mengalami kendala.';
      res.status(503).json({ detail: msg });
    }
  });

  app.post('/sync-products', async (_req, res) => {
    try {
      const [catResp, p1Resp, p2Resp] = await Promise.all([
        fetch('https://geraimuslim.sever.my.id/api/categories'),
        fetch('https://geraimuslim.sever.my.id/api/products?page=1&limit=100'),
        fetch('https://geraimuslim.sever.my.id/api/products?page=2&limit=100'),
      ]);
      if (!catResp.ok || !p1Resp.ok || !p2Resp.ok) {
        throw new Error('Gagal sinkronisasi katalog dari geraimuslim.sever.my.id');
      }
      const cats = (await catResp.json()) as { data: RawCategory[] };
      const p1 = (await p1Resp.json()) as { data: RawProduct[] };
      const p2 = (await p2Resp.json()) as { data: RawProduct[] };
      const rawProducts = [...(p1.data ?? []), ...(p2.data ?? [])];
      const rawCategories = cats.data ?? [];

      const rawDir = path.join(process.cwd(), 'data', 'raw');
      fs.mkdirSync(rawDir, { recursive: true });
      fs.writeFileSync(path.join(rawDir, 'categories.json'), JSON.stringify(rawCategories, null, 2));
      fs.writeFileSync(path.join(rawDir, 'products.json'), JSON.stringify(rawProducts, null, 2));

      const { report } = preprocessCatalog(
        rawProducts,
        rawCategories,
        'https://geraimuslim.sever.my.id/api/products (webhook sync)'
      );
      curatorService.reloadCatalog();
      res.json({ status: 'ok', synced: true, total_products: report.total_products });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi produk.';
      res.status(502).json({ status: 'error', synced: false, message: msg });
    }
  });

  // 1. Health & Readiness endpoint for Full-Stack team
  app.get('/api/assistant/health', (_req, res) => {
    const { report } = loadPreprocessedCatalog();
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      status: hasKey ? 'ready' : 'degraded_missing_key',
      service: 'gerai-muslim-ai-kurator',
      default_config: DEFAULT_CONFIG_ID,
      default_model: MODEL_CONFIGS[DEFAULT_CONFIG_ID].model,
      catalog_products: report.total_products,
      catalog_generated_at: report.generated_at,
      gemini_api_configured: hasKey,
    });
  });

  // 2. List available model configurations
  app.get('/api/assistant/configs', (_req, res) => {
    res.json({
      status: 'ok',
      default_config_id: DEFAULT_CONFIG_ID,
      configs: Object.values(MODEL_CONFIGS),
    });
  });

  // 3. Primary Production Endpoint (1:1 contract with geraimuslim.sever.my.id)
  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const body = req.body ?? {};
      const question = typeof body.question === 'string' ? body.question.trim() : '';

      if (!question) {
        res.status(400).json({
          status: 'error',
          message: 'Pertanyaan tidak boleh kosong.',
        });
        return;
      }

      if (question.length > MAX_QUESTION_LENGTH) {
        res.status(400).json({
          status: 'error',
          message: `Pertanyaan maksimal ${MAX_QUESTION_LENGTH} karakter.`,
        });
        return;
      }

      const sessionId = typeof body.session_id === 'string' ? body.session_id : 'web-guest';
      const requestedConfig =
        typeof body.config_id === 'string' && body.config_id in MODEL_CONFIGS
          ? (body.config_id as ModelConfigId)
          : DEFAULT_CONFIG_ID;

      const data = await curatorService.chat({
        question,
        session_id: sessionId,
        config_id: requestedConfig,
      });

      res.json({
        status: 'ok',
        data,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan pada layanan AI Kurator.';
      const statusCode =
        msg.includes('GEMINI_API_KEY') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
          ? 503
          : 500;
      res.status(statusCode).json({
        status: 'error',
        message: msg,
      });
    }
  });

  // 4. Preprocessing & Catalog Inspection endpoints
  app.get('/api/catalog/report', (_req, res) => {
    const { products, report } = loadPreprocessedCatalog();
    res.json({
      status: 'ok',
      report,
      sample_products: products.slice(0, 12),
    });
  });

  app.get('/api/catalog/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const mode =
      req.query.mode === 'lexical-top3' || req.query.mode === 'hybrid-top8'
        ? req.query.mode
        : 'hybrid-top6';

    if (!q) {
      const products = curatorService.getProducts();
      res.json({
        status: 'ok',
        query: '',
        mode,
        intent: null,
        hits: products.slice(0, 12).map((p) => ({
          product: p,
          score: 0,
          matchedSignals: [],
        })),
      });
      return;
    }

    const { hits, intent } = curatorService.getRetriever().retrieve(q, mode);
    res.json({
      status: 'ok',
      query: q,
      mode,
      intent,
      hits,
    });
  });

  app.post('/api/catalog/sync-live', async (_req, res) => {
    try {
      const [catResp, p1Resp, p2Resp] = await Promise.all([
        fetch('https://geraimuslim.sever.my.id/api/categories'),
        fetch('https://geraimuslim.sever.my.id/api/products?page=1&limit=100'),
        fetch('https://geraimuslim.sever.my.id/api/products?page=2&limit=100'),
      ]);

      if (!catResp.ok || !p1Resp.ok || !p2Resp.ok) {
        throw new Error('Gagal mengambil data terbaru dari geraimuslim.sever.my.id');
      }

      const cats = (await catResp.json()) as { data: RawCategory[] };
      const p1 = (await p1Resp.json()) as { data: RawProduct[] };
      const p2 = (await p2Resp.json()) as { data: RawProduct[] };

      const rawProducts = [...(p1.data ?? []), ...(p2.data ?? [])];
      const rawCategories = cats.data ?? [];

      const rawDir = path.join(process.cwd(), 'data', 'raw');
      fs.mkdirSync(rawDir, { recursive: true });
      fs.writeFileSync(path.join(rawDir, 'categories.json'), JSON.stringify(rawCategories, null, 2));
      fs.writeFileSync(path.join(rawDir, 'products.json'), JSON.stringify(rawProducts, null, 2));

      const { report } = preprocessCatalog(
        rawProducts,
        rawCategories,
        'https://geraimuslim.sever.my.id/api/products (live sync)'
      );
      curatorService.reloadCatalog();

      res.json({
        status: 'ok',
        report,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal sinkronisasi katalog live.';
      res.status(502).json({ status: 'error', message: msg });
    }
  });

  // 5. Multi-Model Evaluation Benchmark endpoints
  app.get('/api/eval/ml-comparison', (_req, res) => {
    res.json({
      status: 'ok',
      report: customIntentClassifier.getComparisonReport(),
    });
  });

  app.get('/api/eval/results', (_req, res) => {
    const saved = loadSavedEvalReport();
    res.json({
      status: 'ok',
      dataset: EVAL_DATASET,
      report: saved,
    });
  });

  app.post('/api/eval/run', async (req, res) => {
    try {
      const requested = Array.isArray(req.body?.config_ids)
        ? (req.body.config_ids.filter((id: unknown) => typeof id === 'string' && id in MODEL_CONFIGS) as ModelConfigId[])
        : undefined;

      const report = await runLiveEvaluation(
        requested && requested.length > 0 ? requested : undefined
      );
      res.json({
        status: 'ok',
        report,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan evaluasi model.';
      res.status(500).json({ status: 'error', message: msg });
    }
  });

  // Serve Vite in development or static dist/ in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Gerai Muslim AI Kurator server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
