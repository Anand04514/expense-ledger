export interface ParsedQuickInput {
  amount: number | null;
  description: string;
}

/**
 * Extracts a monetary amount from free-text quick entry such as:
 * "swiggy dinner 450", "₹320 uber airport", "12.50 coffee", "450.00 lunch"
 */
export function parseQuickInput(raw: string): ParsedQuickInput {
  const trimmed = raw.trim();
  if (!trimmed) return { amount: null, description: '' };

  // Match currency-prefixed or standalone numbers (preferring trailing or leading amounts)
  const amountRegex = /(?:^|\s)(?:₹|\$|€|£|rs\.?\s*)?(\d+(?:,\d{3})*(?:\.\d{1,2})?)(?=\s|$)/gi;
  const matches = Array.from(trimmed.matchAll(amountRegex));

  if (matches.length === 0) {
    return { amount: null, description: trimmed };
  }

  // Prefer the last numeric token (e.g. "swiggy dinner 450" or "cafe 2 go 180")
  const chosen = matches[matches.length - 1];
  const numericStr = chosen[1].replace(/,/g, '');
  const amount = Number.parseFloat(numericStr);

  if (!Number.isFinite(amount) || amount <= 0) {
    return { amount: null, description: trimmed };
  }

  const startIdx = chosen.index ?? 0;
  const before = trimmed.slice(0, startIdx);
  const after = trimmed.slice(startIdx + chosen[0].length);
  const description = `${before} ${after}`.replace(/\s+/g, ' ').trim();

  return {
    amount,
    description: description || trimmed,
  };
}
