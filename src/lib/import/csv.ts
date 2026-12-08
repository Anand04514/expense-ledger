import type { Expense } from '../../db/schema';

export interface ParsedCsvRow {
  date: string;
  description: string;
  amount: number;
  categoryName: string;
  paymentMethod?: string;
  note?: string;
}

export interface ParseCsvResult {
  rows: ParsedCsvRow[];
  /** Rows that could not be used (missing date, description or a positive amount). */
  skipped: number;
}

export interface ImportPlan {
  fresh: Expense[];
  duplicates: number;
}

function clean(value = ''): string {
  return value.trim();
}

/**
 * Split one CSV line, honouring quoted fields (including commas and doubled
 * quotes inside them). The previous regex splitter silently truncated
 * unquoted descriptions that contained spaces.
 */
export function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }

  fields.push(field);
  return fields;
}

export function parseExpenseCsv(text: string): ParseCsvResult {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length < 2) return { rows: [], skipped: 0 };

  const rows: ParsedCsvRow[] = [];
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const date = clean(cols[0]);
    const description = clean(cols[1]);
    const amount = Number.parseFloat(clean(cols[2]));

    // An entry with no usable date cannot be deduplicated or placed on a timeline.
    if (!date || !description || !Number.isFinite(amount) || amount <= 0) {
      skipped += 1;
      continue;
    }

    rows.push({
      date,
      description,
      amount,
      categoryName: clean(cols[3]).toLowerCase(),
      paymentMethod: clean(cols[5]) || undefined,
      note: clean(cols[6]) || undefined,
    });
  }

  return { rows, skipped };
}

/** FNV-1a over the content key — stable across sessions so ids are deterministic. */
export function contentHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function expenseContentKey(
  expense: Pick<Expense, 'date' | 'amount' | 'description' | 'categoryId'>
): string {
  const amount = Math.round(expense.amount * 100) / 100;
  const description = expense.description.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${expense.date}|${amount}|${description}|${expense.categoryId}`;
}

/**
 * Turn parsed rows into expenses that are safe to bulkPut: rows already present
 * in the ledger are skipped (count-aware, so two genuinely identical purchases
 * still import as two), and ids are derived from content rather than Date.now()
 * so re-importing the same file can never create new rows.
 */
export function planCsvImport(
  rows: ParsedCsvRow[],
  existing: Expense[],
  resolveCategoryId: (categoryName: string) => string
): ImportPlan {
  const remaining = new Map<string, number>();
  const usedIds = new Set<string>();

  for (const expense of existing) {
    if (expense.isDemo) continue;
    usedIds.add(expense.id);
    const key = expenseContentKey(expense);
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }

  const fresh: Expense[] = [];
  let duplicates = 0;
  const now = Date.now();

  rows.forEach((row, index) => {
    const categoryId = resolveCategoryId(row.categoryName);
    const key = expenseContentKey({
      date: row.date,
      amount: row.amount,
      description: row.description,
      categoryId,
    });

    const pending = remaining.get(key) ?? 0;
    if (pending > 0) {
      remaining.set(key, pending - 1);
      duplicates += 1;
      return;
    }

    const baseId = `csv-${contentHash(key)}`;
    let id = baseId;
    let suffix = 2;
    while (usedIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(id);

    fresh.push({
      id,
      date: row.date,
      description: row.description,
      amount: row.amount,
      categoryId,
      paymentMethod: row.paymentMethod,
      note: row.note,
      createdAt: now + index,
      updatedAt: now + index,
    });
  });

  return { fresh, duplicates };
}
