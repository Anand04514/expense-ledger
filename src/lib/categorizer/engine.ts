import seedKeywordsRaw from './seed-keywords.json';
import { normalizeText, stringSimilarity, tokenJaccard, tokenize } from './normalizer';

export interface CategorizerCategory {
  id: string;
  name: string;
  color: string;
  archived?: boolean;
}

export interface CategorizerState {
  /** normalized description -> { categoryId: weight } */
  exactHistory: Record<string, Record<string, number>>;
  /** categoryId -> { token: weightedFrequency } */
  tokenCounts: Record<string, Record<string, number>>;
  /** categoryId -> total weighted token count */
  categoryTokenTotals: Record<string, number>;
  /** categoryId -> weighted document count */
  docCounts: Record<string, number>;
  totalDocs: number;
}

export type SuggestionSource = 'history' | 'model' | 'seed' | 'fallback';
export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface CategorySuggestion {
  categoryId: string;
  categoryName: string;
  color: string;
  score: number;
  source: SuggestionSource;
}

export interface SuggestionResult {
  suggestions: CategorySuggestion[];
  confidence: ConfidenceLevel;
  reason: string;
}

const SEED_KEYWORDS = seedKeywordsRaw as Record<string, string[]>;

export function createEmptyModelState(): CategorizerState {
  return {
    exactHistory: {},
    tokenCounts: {},
    categoryTokenTotals: {},
    docCounts: {},
    totalDocs: 0,
  };
}

/**
 * Incrementally updates the categorizer model when an expense is saved.
 * Overrides (where the user picks a category different from the top suggestion)
 * carry a 3x stronger learning signal and gently decay the rejected exact-history weight.
 */
export function learnExpense(
  state: CategorizerState,
  input: {
    description: string;
    categoryId: string;
    suggestedTopCategoryId?: string;
  }
): CategorizerState {
  const norm = normalizeText(input.description);
  const tokens = tokenize(input.description);
  if (!norm && tokens.length === 0) return state;

  const isOverride =
    Boolean(input.suggestedTopCategoryId) &&
    input.suggestedTopCategoryId !== input.categoryId;
  const weight = isOverride ? 3 : 1;

  const next: CategorizerState = {
    exactHistory: { ...state.exactHistory },
    tokenCounts: { ...state.tokenCounts },
    categoryTokenTotals: { ...state.categoryTokenTotals },
    docCounts: { ...state.docCounts },
    totalDocs: state.totalDocs + weight,
  };

  if (norm) {
    const prevMap = { ...(next.exactHistory[norm] ?? {}) };
    if (isOverride && input.suggestedTopCategoryId && prevMap[input.suggestedTopCategoryId]) {
      prevMap[input.suggestedTopCategoryId] = prevMap[input.suggestedTopCategoryId] * 0.4;
    }
    prevMap[input.categoryId] = (prevMap[input.categoryId] ?? 0) + weight;
    next.exactHistory[norm] = prevMap;
  }

  next.docCounts[input.categoryId] = (next.docCounts[input.categoryId] ?? 0) + weight;

  const catTokens = { ...(next.tokenCounts[input.categoryId] ?? {}) };
  let catTotal = next.categoryTokenTotals[input.categoryId] ?? 0;

  for (const token of tokens) {
    catTokens[token] = (catTokens[token] ?? 0) + weight;
    catTotal += weight;
  }

  next.tokenCounts[input.categoryId] = catTokens;
  next.categoryTokenTotals[input.categoryId] = catTotal;

  return next;
}

export function bootstrapModelFromHistory(
  expenses: Array<{ description: string; categoryId: string }>
): CategorizerState {
  let state = createEmptyModelState();
  for (const exp of expenses) {
    state = learnExpense(state, {
      description: exp.description,
      categoryId: exp.categoryId,
    });
  }
  return state;
}

/**
 * Layered local suggestion engine:
 * 1. Exact & fuzzy match against user's own past descriptions
 * 2. Incremental Multinomial Naive Bayes over learned token frequencies
 * 3. Built-in seed keyword dictionary for cold start
 */
export function suggestCategories(
  rawDescription: string,
  state: CategorizerState,
  categories: CategorizerCategory[]
): SuggestionResult {
  const active = categories.filter((c) => !c.archived);
  if (active.length === 0) {
    return { suggestions: [], confidence: 'low', reason: 'No active categories' };
  }

  const norm = normalizeText(rawDescription);
  const tokens = tokenize(rawDescription);

  if (!norm) {
    return {
      suggestions: active.slice(0, 3).map((c) => ({
        categoryId: c.id,
        categoryName: c.name,
        color: c.color,
        score: 0,
        source: 'fallback',
      })),
      confidence: 'low',
      reason: 'Type a description to see suggestions',
    };
  }

  const activeIds = new Set(active.map((c) => c.id));
  const scores = new Map<string, { score: number; source: SuggestionSource }>();
  const addScore = (catId: string, val: number, source: SuggestionSource) => {
    if (!activeIds.has(catId) || val <= 0) return;
    const prev = scores.get(catId);
    if (!prev) {
      scores.set(catId, { score: val, source });
    } else {
      // Keep the highest-priority source label when combining
      const priority: Record<SuggestionSource, number> = {
        history: 4,
        model: 3,
        seed: 2,
        fallback: 1,
      };
      scores.set(catId, {
        score: prev.score + val,
        source: priority[source] > priority[prev.source] ? source : prev.source,
      });
    }
  };

  // --- Layer A: Exact & Fuzzy match against past descriptions ---
  const exactMap = state.exactHistory[norm];
  if (exactMap) {
    const totalW = Object.values(exactMap).reduce((s, v) => s + v, 0);
    for (const [catId, w] of Object.entries(exactMap)) {
      if (totalW > 0) addScore(catId, 1.2 * (w / totalW), 'history');
    }
  } else {
    // Fuzzy match against past normalized descriptions
    const historyKeys = Object.keys(state.exactHistory);
    for (const pastKey of historyKeys) {
      const pastTokens = pastKey.split(' ').filter((t) => t.length >= 2);
      const jac = tokenJaccard(tokens, pastTokens);
      const sim = jac > 0 ? jac : stringSimilarity(norm, pastKey);
      if (sim >= 0.6) {
        const pastMap = state.exactHistory[pastKey];
        const totalW = Object.values(pastMap).reduce((s, v) => s + v, 0);
        for (const [catId, w] of Object.entries(pastMap)) {
          if (totalW > 0) addScore(catId, 0.85 * sim * (w / totalW), 'history');
        }
      }
    }
  }

  // --- Layer B: Incremental Multinomial Naive Bayes ---
  if (state.totalDocs > 0 && tokens.length > 0) {
    const vocab = new Set<string>();
    for (const catMap of Object.values(state.tokenCounts)) {
      for (const tok of Object.keys(catMap)) vocab.add(tok);
    }
    const vocabSize = Math.max(vocab.size, 1);

    const logPosteriors: Array<{ catId: string; logP: number; hasTokenHit: boolean }> = [];
    for (const cat of active) {
      const docCount = state.docCounts[cat.id] ?? 0;
      if (docCount === 0) continue;

      let logP = Math.log(docCount / state.totalDocs);
      const catTokMap = state.tokenCounts[cat.id] ?? {};
      const catTotal = state.categoryTokenTotals[cat.id] ?? 0;
      let hasTokenHit = false;

      for (const tok of tokens) {
        const count = catTokMap[tok] ?? 0;
        if (count > 0) hasTokenHit = true;
        logP += Math.log((count + 1) / (catTotal + vocabSize));
      }

      if (hasTokenHit) {
        logPosteriors.push({ catId: cat.id, logP, hasTokenHit });
      }
    }

    if (logPosteriors.length > 0) {
      const maxLog = Math.max(...logPosteriors.map((p) => p.logP));
      const exps = logPosteriors.map((p) => ({
        catId: p.catId,
        prob: Math.exp(p.logP - maxLog),
      }));
      const sumExp = exps.reduce((s, e) => s + e.prob, 0);
      for (const e of exps) {
        const normalizedProb = sumExp > 0 ? e.prob / sumExp : 0;
        if (normalizedProb > 0.08) {
          addScore(e.catId, 0.75 * normalizedProb, 'model');
        }
      }
    }
  }

  // --- Layer C: Seed Keyword Dictionary ---
  for (const cat of active) {
    const keywords = SEED_KEYWORDS[cat.id] ?? [];
    if (keywords.length === 0) continue;
    let hits = 0;
    for (const kw of keywords) {
      if (tokens.includes(kw) || (kw.length >= 4 && norm.includes(kw))) {
        hits += 1;
      }
    }
    if (hits > 0) {
      addScore(cat.id, Math.min(0.65, 0.45 + (hits - 1) * 0.15), 'seed');
    }
  }

  // Build sorted top-3 suggestions
  const ranked: CategorySuggestion[] = Array.from(scores.entries())
    .map(([catId, info]) => {
      const cat = active.find((c) => c.id === catId)!;
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        color: cat.color,
        score: info.score,
        source: info.source,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  // Fill remaining slots up to 3 with fallback active categories
  for (const cat of active) {
    if (ranked.length >= 3) break;
    if (!ranked.some((r) => r.categoryId === cat.id)) {
      ranked.push({
        categoryId: cat.id,
        categoryName: cat.name,
        color: cat.color,
        score: 0,
        source: 'fallback',
      });
    }
  }

  const top = ranked[0];
  const second = ranked[1];
  const margin = top && second ? top.score - second.score : top?.score ?? 0;

  let confidence: ConfidenceLevel = 'low';
  let reason = 'Low confidence — pick a category';

  if (top && top.score >= 0.65 && margin >= 0.18) {
    confidence = 'high';
    reason =
      top.source === 'history'
        ? 'Matched past entry'
        : top.source === 'model'
          ? 'Learned from your history'
          : 'Matched keyword';
  } else if (top && top.score >= 0.35) {
    confidence = 'medium';
    reason =
      top.source === 'history'
        ? 'Similar to past entry'
        : top.source === 'model'
          ? 'Likely match'
          : 'Keyword match';
  }

  return { suggestions: ranked, confidence, reason };
}
