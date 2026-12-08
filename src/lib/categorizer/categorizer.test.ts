import { describe, it, expect } from 'vitest';
import {
  createEmptyModelState,
  learnExpense,
  suggestCategories,
  parseQuickInput,
  type CategorizerCategory,
} from './index';

const CATEGORIES: CategorizerCategory[] = [
  { id: 'cat-food', name: 'Food', color: '#c24d2c' },
  { id: 'cat-transport', name: 'Transport', color: '#2b5b84' },
  { id: 'cat-bills', name: 'Rent & Bills', color: '#4a5568' },
  { id: 'cat-groceries', name: 'Groceries', color: '#2e6f40' },
  { id: 'cat-shopping', name: 'Shopping', color: '#8c4a6b' },
  { id: 'cat-health', name: 'Health', color: '#1d7874' },
  { id: 'cat-entertainment', name: 'Entertainment', color: '#a86c16' },
  { id: 'cat-education', name: 'Education', color: '#5b4b8a' },
  { id: 'cat-travel', name: 'Travel', color: '#a65e2e' },
  { id: 'cat-misc', name: 'Misc', color: '#6e675c' },
];

describe('parseQuickInput', () => {
  it('extracts trailing amount and description', () => {
    expect(parseQuickInput('swiggy dinner 450')).toEqual({
      amount: 450,
      description: 'swiggy dinner',
    });
  });

  it('extracts currency-prefixed leading amount', () => {
    expect(parseQuickInput('₹320 uber airport')).toEqual({
      amount: 320,
      description: 'uber airport',
    });
  });

  it('extracts decimal amounts', () => {
    expect(parseQuickInput('coffee 12.50')).toEqual({
      amount: 12.5,
      description: 'coffee',
    });
  });

  it('returns null amount when no number present', () => {
    expect(parseQuickInput('lunch with team')).toEqual({
      amount: null,
      description: 'lunch with team',
    });
  });
});

describe('suggestCategories — 30+ realistic cold-start descriptions', () => {
  const emptyState = createEmptyModelState();

  const realisticCases: Array<[string, string]> = [
    ['zomato biryani 320', 'cat-food'],
    ['swiggy lunch bowl', 'cat-food'],
    ['Blue Tokai iced coffee', 'cat-food'],
    ['Third Wave cappuccino', 'cat-food'],
    ['Corner darshini masala dosa', 'cat-food'],
    ['Uber auto to office', 'cat-transport'],
    ['Ola cab to Indiranagar', 'cat-transport'],
    ['Namma Metro card topup', 'cat-transport'],
    ['Shell petrol refill', 'cat-transport'],
    ['Airport taxi toll', 'cat-transport'],
    ['Monthly apartment rent', 'cat-bills'],
    ['BESCOM electricity bill', 'cat-bills'],
    ['ACT Fibernet wifi', 'cat-bills'],
    ['Jio mobile recharge', 'cat-bills'],
    ['Water society maintenance', 'cat-bills'],
    ['BigBasket fresh vegetables', 'cat-groceries'],
    ['Blinkit milk bread eggs', 'cat-groceries'],
    ['Zepto paneer and fruits', 'cat-groceries'],
    ['DMart monthly groceries', 'cat-groceries'],
    ['Uniqlo cotton shirt', 'cat-shopping'],
    ['Amazon electronics cable', 'cat-shopping'],
    ['Myntra running shoes', 'cat-shopping'],
    ['Apollo pharmacy vitamins', 'cat-health'],
    ['Cult fitness gym renewal', 'cat-health'],
    ['Dentist clinic checkup', 'cat-health'],
    ['PVR IMAX movie tickets', 'cat-entertainment'],
    ['Netflix & Spotify subscription', 'cat-entertainment'],
    ['BookMyShow concert tickets', 'cat-entertainment'],
    ['Blossom Book House paperbacks', 'cat-education'],
    ['Udemy TypeScript course', 'cat-education'],
    ['IndiGo weekend flight booking', 'cat-travel'],
    ['Airbnb homestay Coorg', 'cat-travel'],
    ['Dry cleaning & laundry', 'cat-misc'],
  ];

  it.each(realisticCases)('suggests %s -> %s', (raw, expectedCatId) => {
    const parsed = parseQuickInput(raw);
    const result = suggestCategories(parsed.description, emptyState, CATEGORIES);
    expect(result.suggestions.length).toBe(3);
    expect(result.suggestions[0].categoryId).toBe(expectedCatId);
  });
});

describe('suggestCategories — learning & override adaptation', () => {
  it('learns new custom merchant associations incrementally', () => {
    let state = createEmptyModelState();
    // "MTR Lalbagh" has no seed keywords
    const before = suggestCategories('MTR Lalbagh', state, CATEGORIES);
    expect(before.confidence).toBe('low');

    state = learnExpense(state, {
      description: 'MTR Lalbagh',
      categoryId: 'cat-food',
    });

    const after = suggestCategories('MTR Lalbagh', state, CATEGORIES);
    expect(after.suggestions[0].categoryId).toBe('cat-food');
    expect(after.suggestions[0].source).toBe('history');
    expect(after.confidence).toBe('high');
  });

  it('matches fuzzy variations of past descriptions', () => {
    let state = createEmptyModelState();
    state = learnExpense(state, {
      description: 'Araku Coffee Indiranagar',
      categoryId: 'cat-food',
    });

    const result = suggestCategories('Araku Coffee', state, CATEGORIES);
    expect(result.suggestions[0].categoryId).toBe('cat-food');
  });

  it('adapts quickly when user overrides a suggested category', () => {
    let state = createEmptyModelState();
    // Seed matches "amazon" -> Shopping initially
    const initial = suggestCategories('Amazon Prime membership', state, CATEGORIES);
    const initialTop = initial.suggestions[0].categoryId;

    // User overrides twice to Entertainment
    state = learnExpense(state, {
      description: 'Amazon Prime membership',
      categoryId: 'cat-entertainment',
      suggestedTopCategoryId: initialTop,
    });
    state = learnExpense(state, {
      description: 'Amazon Prime membership',
      categoryId: 'cat-entertainment',
      suggestedTopCategoryId: initialTop,
    });

    const adapted = suggestCategories('Amazon Prime membership', state, CATEGORIES);
    expect(adapted.suggestions[0].categoryId).toBe('cat-entertainment');
  });

  it('reports low confidence instead of guessing confidently on unknown text', () => {
    const state = createEmptyModelState();
    const result = suggestCategories('xyzzy qwert', state, CATEGORIES);
    expect(result.confidence).toBe('low');
    expect(result.reason.toLowerCase()).toContain('low confidence');
  });
});
