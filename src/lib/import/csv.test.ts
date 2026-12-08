import { describe, expect, it } from 'vitest';
import type { Expense } from '../../db/schema';
import {
  expenseContentKey,
  parseExpenseCsv,
  planCsvImport,
  type ParsedCsvRow,
} from './csv';

const HEADER = 'date,description,amount,category,subcategory,paymentMethod,note';

function expense(partial: Partial<Expense> & Pick<Expense, 'id' | 'date' | 'description' | 'amount'>): Expense {
  return {
    categoryId: 'cat-food',
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

const rows: ParsedCsvRow[] = [
  {
    date: '2026-12-01',
    description: 'Swiggy lunch bowl',
    amount: 320,
    categoryName: 'food',
    paymentMethod: 'UPI',
  },
  {
    date: '2026-12-02',
    description: 'Uber auto to office',
    amount: 145,
    categoryName: 'transport',
  },
];

const resolve = (name: string) => (name === 'transport' ? 'cat-transport' : 'cat-food');

describe('parseExpenseCsv', () => {
  it('parses header plus rows and lowercases the category', () => {
    const { rows: parsed, skipped } = parseExpenseCsv(
      [HEADER, '2026-12-01,Swiggy lunch bowl,320,Food,,UPI,', '2026-12-02,Uber auto,145,Transport,,,'].join('\n')
    );
    expect(skipped).toBe(0);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      date: '2026-12-01',
      description: 'Swiggy lunch bowl',
      amount: 320,
      categoryName: 'food',
      paymentMethod: 'UPI',
    });
    expect(parsed[1].categoryName).toBe('transport');
  });

  it('keeps unquoted descriptions that contain spaces intact', () => {
    const { rows: parsed } = parseExpenseCsv(
      [HEADER, '2026-12-06,Namma Metro card topup,250,Transport,,UPI,monthly pass'].join('\n')
    );
    expect(parsed[0].description).toBe('Namma Metro card topup');
    expect(parsed[0].note).toBe('monthly pass');
  });

  it('handles quoted fields containing commas and escaped quotes', () => {
    const { rows: parsed } = parseExpenseCsv(
      [
        HEADER,
        '2026-12-07,"Dinner at ""Burma Burma"", Indiranagar",1850,Food,,Card,',
      ].join('\n')
    );
    expect(parsed[0].description).toBe('Dinner at "Burma Burma", Indiranagar');
    expect(parsed[0].amount).toBe(1850);
    expect(parsed[0].categoryName).toBe('food');
  });

  it('counts unusable rows instead of importing them with a fallback date', () => {
    const { rows: parsed, skipped } = parseExpenseCsv(
      [HEADER, ',Missing date,120,food,,,', '2026-12-03,,90,food,,,', '2026-12-04,Zero amount,0,food,,,'].join('\n')
    );
    expect(parsed).toHaveLength(0);
    expect(skipped).toBe(3);
  });

  it('returns nothing for a header-only or empty file', () => {
    expect(parseExpenseCsv(HEADER)).toEqual({ rows: [], skipped: 0 });
    expect(parseExpenseCsv('')).toEqual({ rows: [], skipped: 0 });
  });
});

describe('planCsvImport', () => {
  it('imports every row once into an empty ledger', () => {
    const plan = planCsvImport(rows, [], resolve);
    expect(plan.fresh).toHaveLength(2);
    expect(plan.duplicates).toBe(0);
    expect(plan.fresh[0].categoryId).toBe('cat-food');
    expect(plan.fresh[1].categoryId).toBe('cat-transport');
  });

  it('re-importing the same file adds nothing (the reported bug)', () => {
    const first = planCsvImport(rows, [], resolve);
    const second = planCsvImport(rows, first.fresh, resolve);
    expect(second.fresh).toHaveLength(0);
    expect(second.duplicates).toBe(2);

    const third = planCsvImport(rows, [...first.fresh, ...second.fresh], resolve);
    expect(third.fresh).toHaveLength(0);
  });

  it('keeps genuinely repeated purchases in the same file', () => {
    const coffee = (): ParsedCsvRow => ({
      date: '2026-12-05',
      description: 'Blue Tokai coffee',
      amount: 180,
      categoryName: 'food',
    });
    const plan = planCsvImport([coffee(), coffee()], [], resolve);
    expect(plan.fresh).toHaveLength(2);
    expect(plan.fresh[0].id).not.toBe(plan.fresh[1].id);
  });

  it('only adds the shortfall when the ledger already holds one copy', () => {
    const coffee: ParsedCsvRow = {
      date: '2026-12-05',
      description: 'Blue Tokai coffee',
      amount: 180,
      categoryName: 'food',
    };
    const existing = [
      expense({ id: 'existing-1', date: '2026-12-05', description: 'Blue Tokai coffee', amount: 180 }),
    ];
    const plan = planCsvImport([coffee, coffee], existing, resolve);
    expect(plan.fresh).toHaveLength(1);
    expect(plan.duplicates).toBe(1);
  });

  it('matches case-insensitively and ignores float noise in amounts', () => {
    const existing = [
      expense({ id: 'existing-1', date: '2026-12-01', description: 'SWIGGY LUNCH BOWL', amount: 320.0 }),
    ];
    const plan = planCsvImport(rows, existing, resolve);
    expect(plan.duplicates).toBe(1);
    expect(plan.fresh).toHaveLength(1);
  });

  it('does not treat demo entries as already imported', () => {
    const demo = [
      expense({
        id: 'demo-1',
        date: '2026-12-01',
        description: 'Swiggy lunch bowl',
        amount: 320,
        isDemo: true,
      }),
    ];
    const plan = planCsvImport(rows, demo, resolve);
    expect(plan.fresh).toHaveLength(2);
  });

  it('survives rows previously imported with random ids', () => {
    const legacy = [
      expense({
        id: 'csv-1765000000000-1',
        date: '2026-12-01',
        description: 'Swiggy lunch bowl',
        amount: 320,
      }),
    ];
    const plan = planCsvImport(rows, legacy, resolve);
    expect(plan.duplicates).toBe(1);
    expect(plan.fresh).toHaveLength(1);
  });

  it('derives ids from content so the same row always maps to the same id', () => {
    const key = expenseContentKey({
      date: '2026-12-01',
      amount: 320,
      description: 'Swiggy lunch bowl',
      categoryId: 'cat-food',
    });
    const a = planCsvImport(rows, [], resolve);
    const b = planCsvImport(rows, [], resolve);
    expect(a.fresh[0].id).toBe(b.fresh[0].id);
    expect(expenseContentKey({
      date: '2026-12-01',
      amount: 320,
      description: '  swiggy   lunch bowl ',
      categoryId: 'cat-food',
    })).toBe(key);
  });
});
