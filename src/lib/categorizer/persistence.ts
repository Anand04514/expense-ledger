import { db } from '../../db/schema';
import {
  bootstrapModelFromHistory,
  createEmptyModelState,
  learnExpense,
  type CategorizerState,
} from './engine';

export async function loadOrBootstrapModel(): Promise<CategorizerState> {
  const existing = await db.categorizerModel.get('model');
  if (existing) {
    try {
      return JSON.parse(existing.stateJson) as CategorizerState;
    } catch {
      // Fall through to re-bootstrap if corrupted
    }
  }

  const expenses = await db.expenses.toArray();
  const state =
    expenses.length > 0
      ? bootstrapModelFromHistory(expenses)
      : createEmptyModelState();

  await db.categorizerModel.put({
    id: 'model',
    stateJson: JSON.stringify(state),
    updatedAt: Date.now(),
  });
  return state;
}

export async function recordExpenseLearning(input: {
  description: string;
  categoryId: string;
  suggestedTopCategoryId?: string;
}): Promise<CategorizerState> {
  const current = await loadOrBootstrapModel();
  const next = learnExpense(current, input);
  await db.categorizerModel.put({
    id: 'model',
    stateJson: JSON.stringify(next),
    updatedAt: Date.now(),
  });
  return next;
}
