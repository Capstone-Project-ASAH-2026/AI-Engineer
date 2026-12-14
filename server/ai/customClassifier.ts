import fs from 'node:fs';
import path from 'node:path';

export type CustomerIntentLabel =
  | 'rekomendasi_usia'
  | 'cek_preorder_stok'
  | 'cari_produk_budget'
  | 'out_of_scope';

export interface IntentSample {
  text: string;
  intent: CustomerIntentLabel;
}

export interface ClassMetrics {
  label: CustomerIntentLabel;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface ClassifierComparisonEntry {
  model_name: string;
  algorithm: string;
  accuracy_pct: number;
  macro_precision_pct: number;
  macro_recall_pct: number;
  macro_f1_pct: number;
  train_samples: number;
  test_samples: number;
  vocab_size: number;
  per_class: ClassMetrics[];
}

export interface MlModelComparisonReport {
  trained_at: string;
  dataset_path: string;
  total_samples: number;
  class_distribution: Record<CustomerIntentLabel, number>;
  split_ratio: string;
  winner_model: string;
  models: ClassifierComparisonEntry[];
}

const LABELS: CustomerIntentLabel[] = [
  'rekomendasi_usia',
  'cek_preorder_stok',
  'cari_produk_budget',
  'out_of_scope',
];

const DATASET_PATH = path.join(process.cwd(), 'data', 'raw', 'intent_dataset.json');
const COMPARISON_OUT_PATH = path.join(
  process.cwd(),
  'data',
  'processed',
  'ml_model_comparison.json'
);

function extractNgrams(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter((w) => w.length >= 2);
  const features = [...words];
  for (let i = 0; i < words.length - 1; i++) {
    features.push(`${words[i]}_${words[i + 1]}`);
  }
  return features;
}

function stratifiedSplit(samples: IntentSample[], testRatio = 0.25): {
  train: IntentSample[];
  test: IntentSample[];
} {
  const train: IntentSample[] = [];
  const test: IntentSample[] = [];

  for (const label of LABELS) {
    const group = samples.filter((s) => s.intent === label);
    const testCount = Math.max(1, Math.round(group.length * testRatio));
    // Deterministic interleaved split so every class is evenly represented
    group.forEach((item, idx) => {
      if (idx % Math.max(2, Math.floor(group.length / testCount)) === 0 && test.filter((t) => t.intent === label).length < testCount) {
        test.push(item);
      } else {
        train.push(item);
      }
    });
  }

  return { train, test };
}

class MultinomialNaiveBayes {
  private vocab: string[] = [];
  private vocabIndex = new Map<string, number>();
  private logPriors = new Map<CustomerIntentLabel, number>();
  private logLikelihoods = new Map<CustomerIntentLabel, Float64Array>();
  private alpha = 0.5;

  public fit(train: IntentSample[]): number {
    const vocabSet = new Set<string>();
    const classDocs = new Map<CustomerIntentLabel, string[][]>();
    for (const label of LABELS) classDocs.set(label, []);

    for (const sample of train) {
      const toks = extractNgrams(sample.text);
      classDocs.get(sample.intent)!.push(toks);
      for (const t of toks) vocabSet.add(t);
    }

    this.vocab = Array.from(vocabSet);
    this.vocabIndex = new Map(this.vocab.map((w, i) => [w, i]));
    const V = this.vocab.length;
    const totalDocs = train.length;

    for (const label of LABELS) {
      const docs = classDocs.get(label)!;
      this.logPriors.set(label, Math.log((docs.length + 1e-6) / totalDocs));

      const counts = new Float64Array(V);
      let totalTokens = 0;
      for (const toks of docs) {
        for (const t of toks) {
          const idx = this.vocabIndex.get(t);
          if (idx !== undefined) {
            counts[idx] += 1;
            totalTokens += 1;
          }
        }
      }

      const denom = totalTokens + this.alpha * V;
      const logProbs = new Float64Array(V);
      for (let i = 0; i < V; i++) {
        logProbs[i] = Math.log((counts[i] + this.alpha) / denom);
      }
      this.logLikelihoods.set(label, logProbs);
    }

    return V;
  }

  public predictWithScores(text: string): {
    intent: CustomerIntentLabel;
    confidence: number;
    scores: Record<CustomerIntentLabel, number>;
  } {
    const toks = extractNgrams(text);
    const rawLogScores: Record<string, number> = {};

    for (const label of LABELS) {
      let score = this.logPriors.get(label) ?? -10;
      const ll = this.logLikelihoods.get(label)!;
      for (const t of toks) {
        const idx = this.vocabIndex.get(t);
        if (idx !== undefined) {
          score += ll[idx];
        }
      }
      rawLogScores[label] = score;
    }

    const maxLog = Math.max(...LABELS.map((l) => rawLogScores[l]));
    const exps: Record<string, number> = {};
    let sumExp = 0;
    for (const label of LABELS) {
      const e = Math.exp(rawLogScores[label] - maxLog);
      exps[label] = e;
      sumExp += e;
    }

    const probs = {} as Record<CustomerIntentLabel, number>;
    let bestLabel: CustomerIntentLabel = LABELS[0];
    let bestProb = -1;
    for (const label of LABELS) {
      const p = Math.round((exps[label] / sumExp) * 1000) / 1000;
      probs[label] = p;
      if (p > bestProb) {
        bestProb = p;
        bestLabel = label;
      }
    }

    return { intent: bestLabel, confidence: bestProb, scores: probs };
  }
}

class SoftmaxLogisticRegression {
  private vocab: string[] = [];
  private vocabIndex = new Map<string, number>();
  private idf: Float64Array = new Float64Array(0);
  private weights: Float64Array[] = [];
  private biases: Float64Array = new Float64Array(LABELS.length);

  private vectorize(text: string): Map<number, number> {
    const toks = extractNgrams(text);
    const tf = new Map<number, number>();
    for (const t of toks) {
      const idx = this.vocabIndex.get(t);
      if (idx !== undefined) {
        tf.set(idx, (tf.get(idx) ?? 0) + 1);
      }
    }
    let normSq = 0;
    for (const [idx, count] of tf.entries()) {
      const w = (1 + Math.log(count)) * this.idf[idx];
      tf.set(idx, w);
      normSq += w * w;
    }
    const norm = Math.sqrt(normSq) || 1;
    for (const [idx, w] of tf.entries()) {
      tf.set(idx, w / norm);
    }
    return tf;
  }

  public fit(train: IntentSample[], epochs = 260, lr = 1.2, l2 = 0.0006): number {
    const vocabSet = new Set<string>();
    const tokenized = train.map((s) => extractNgrams(s.text));
    tokenized.forEach((toks) => toks.forEach((t) => vocabSet.add(t)));

    this.vocab = Array.from(vocabSet);
    this.vocabIndex = new Map(this.vocab.map((w, i) => [w, i]));
    const V = this.vocab.length;
    const N = train.length;

    const df = new Float64Array(V);
    for (const toks of tokenized) {
      const uniq = new Set(toks);
      for (const t of uniq) {
        const idx = this.vocabIndex.get(t);
        if (idx !== undefined) df[idx] += 1;
      }
    }

    this.idf = new Float64Array(V);
    for (let i = 0; i < V; i++) {
      this.idf[i] = Math.log((N + 1) / (df[i] + 1)) + 1;
    }

    const K = LABELS.length;
    this.weights = Array.from({ length: K }, () => new Float64Array(V));
    this.biases = new Float64Array(K);

    const vectors = train.map((s) => ({
      vec: this.vectorize(s.text),
      y: LABELS.indexOf(s.intent),
    }));

    for (let epoch = 0; epoch < epochs; epoch++) {
      const gradW = Array.from({ length: K }, () => new Float64Array(V));
      const gradB = new Float64Array(K);

      for (const { vec, y } of vectors) {
        const logits = new Float64Array(K);
        for (let k = 0; k < K; k++) {
          let sum = this.biases[k];
          const wk = this.weights[k];
          for (const [idx, val] of vec.entries()) {
            sum += wk[idx] * val;
          }
          logits[k] = sum;
        }
        const maxL = Math.max(...logits);
        let sumExp = 0;
        const probs = new Float64Array(K);
        for (let k = 0; k < K; k++) {
          probs[k] = Math.exp(logits[k] - maxL);
          sumExp += probs[k];
        }
        for (let k = 0; k < K; k++) {
          const err = probs[k] / sumExp - (k === y ? 1 : 0);
          gradB[k] += err;
          const gwk = gradW[k];
          for (const [idx, val] of vec.entries()) {
            gwk[idx] += err * val;
          }
        }
      }

      for (let k = 0; k < K; k++) {
        this.biases[k] -= lr * (gradB[k] / N);
        const wk = this.weights[k];
        const gwk = gradW[k];
        for (let i = 0; i < V; i++) {
          wk[i] -= lr * (gwk[i] / N + l2 * wk[i]);
        }
      }
    }

    return V;
  }

  public predictWithScores(text: string): {
    intent: CustomerIntentLabel;
    confidence: number;
    scores: Record<CustomerIntentLabel, number>;
  } {
    const vec = this.vectorize(text);
    const K = LABELS.length;
    const logits = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      let sum = this.biases[k];
      const wk = this.weights[k];
      for (const [idx, val] of vec.entries()) {
        sum += wk[idx] * val;
      }
      logits[k] = sum;
    }

    const maxL = Math.max(...logits);
    let sumExp = 0;
    const exps = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      exps[k] = Math.exp(logits[k] - maxL);
      sumExp += exps[k];
    }

    const scores = {} as Record<CustomerIntentLabel, number>;
    let bestLabel: CustomerIntentLabel = LABELS[0];
    let bestProb = -1;
    for (let k = 0; k < K; k++) {
      const p = Math.round((exps[k] / sumExp) * 1000) / 1000;
      scores[LABELS[k]] = p;
      if (p > bestProb) {
        bestProb = p;
        bestLabel = LABELS[k];
      }
    }

    return { intent: bestLabel, confidence: bestProb, scores };
  }
}

function evaluateClassifier(
  test: IntentSample[],
  predictFn: (text: string) => CustomerIntentLabel,
  meta: {
    model_name: string;
    algorithm: string;
    train_samples: number;
    vocab_size: number;
  }
): ClassifierComparisonEntry {
  const preds = test.map((t) => ({ actual: t.intent, pred: predictFn(t.text) }));
  const correct = preds.filter((p) => p.actual === p.pred).length;
  const accuracyPct = Math.round((correct / Math.max(preds.length, 1)) * 1000) / 10;

  const perClass: ClassMetrics[] = LABELS.map((label) => {
    const tp = preds.filter((p) => p.actual === label && p.pred === label).length;
    const fp = preds.filter((p) => p.actual !== label && p.pred === label).length;
    const fn = preds.filter((p) => p.actual === label && p.pred !== label).length;
    const support = preds.filter((p) => p.actual === label).length;

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    return {
      label,
      precision: Math.round(precision * 1000) / 10,
      recall: Math.round(recall * 1000) / 10,
      f1: Math.round(f1 * 1000) / 10,
      support,
    };
  });

  const avg = (vals: number[]) =>
    Math.round((vals.reduce((a, b) => a + b, 0) / Math.max(vals.length, 1)) * 10) / 10;

  return {
    model_name: meta.model_name,
    algorithm: meta.algorithm,
    accuracy_pct: accuracyPct,
    macro_precision_pct: avg(perClass.map((c) => c.precision)),
    macro_recall_pct: avg(perClass.map((c) => c.recall)),
    macro_f1_pct: avg(perClass.map((c) => c.f1)),
    train_samples: meta.train_samples,
    test_samples: test.length,
    vocab_size: meta.vocab_size,
    per_class: perClass,
  };
}

class CustomIntentClassifierEngine {
  private nb = new MultinomialNaiveBayes();
  private lr = new SoftmaxLogisticRegression();
  private comparisonReport!: MlModelComparisonReport;

  constructor() {
    this.trainAndEvaluate();
  }

  public trainAndEvaluate(): MlModelComparisonReport {
    const samples: IntentSample[] = JSON.parse(fs.readFileSync(DATASET_PATH, 'utf8'));
    const classDistribution = {
      rekomendasi_usia: 0,
      cek_preorder_stok: 0,
      cari_produk_budget: 0,
      out_of_scope: 0,
    } satisfies Record<CustomerIntentLabel, number>;

    for (const s of samples) {
      classDistribution[s.intent] += 1;
    }

    const { train, test } = stratifiedSplit(samples, 0.25);

    const nbVocab = this.nb.fit(train);
    const lrVocab = this.lr.fit(train);

    const nbMetrics = evaluateClassifier(test, (t) => this.nb.predictWithScores(t).intent, {
      model_name: 'Multinomial Naive Bayes (Custom)',
      algorithm: 'N-Gram Bag-of-Words + Laplace Smoothing (alpha=0.5)',
      train_samples: train.length,
      vocab_size: nbVocab,
    });

    const lrMetrics = evaluateClassifier(test, (t) => this.lr.predictWithScores(t).intent, {
      model_name: 'Softmax Logistic Regression (Custom)',
      algorithm: 'TF-IDF Unigram+Bigram + L2 Regularized Gradient Descent',
      train_samples: train.length,
      vocab_size: lrVocab,
    });

    // Refit winner on full dataset after held-out evaluation? Keep held-out trained or full-refit for production inference.
    // Let's keep a dedicated inference instance or refit after logging held-out metrics so production sees 100% of examples!
    const winner =
      lrMetrics.macro_f1_pct >= nbMetrics.macro_f1_pct ? lrMetrics.model_name : nbMetrics.model_name;

    this.nb.fit(samples);
    this.lr.fit(samples);

    const report: MlModelComparisonReport = {
      trained_at: new Date().toISOString(),
      dataset_path: 'data/raw/intent_dataset.json',
      total_samples: samples.length,
      class_distribution: classDistribution,
      split_ratio: '75% Train / 25% Stratified Test',
      winner_model: winner,
      models: [nbMetrics, lrMetrics],
    };

    fs.mkdirSync(path.dirname(COMPARISON_OUT_PATH), { recursive: true });
    fs.writeFileSync(COMPARISON_OUT_PATH, JSON.stringify(report, null, 2));
    this.comparisonReport = report;
    return report;
  }

  public classify(text: string): {
    intent: CustomerIntentLabel;
    confidence: number;
    scores: Record<CustomerIntentLabel, number>;
    model: string;
  } {
    const lrPred = this.lr.predictWithScores(text);
    const nbPred = this.nb.predictWithScores(text);
    const useLr = this.comparisonReport.winner_model.includes('Logistic Regression');
    const chosen = useLr ? lrPred : nbPred;
    return {
      ...chosen,
      model: this.comparisonReport.winner_model,
    };
  }

  public getComparisonReport(): MlModelComparisonReport {
    return this.comparisonReport;
  }
}

export const customIntentClassifier = new CustomIntentClassifierEngine();
