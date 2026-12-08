import { format, parseISO, isToday, isYesterday } from 'date-fns';

export interface FormatCurrencyOptions {
  currency?: string;
  locale?: string;
  compact?: boolean;
  maximumFractionDigits?: number;
}

/**
 * Formats a monetary amount using Intl.NumberFormat with tabular-nums friendly output.
 */
export function formatCurrency(
  amount: number,
  {
    currency = 'INR',
    locale = 'en-IN',
    compact = false,
    maximumFractionDigits,
  }: FormatCurrencyOptions = {}
): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  const maxDigits =
    maximumFractionDigits !== undefined
      ? maximumFractionDigits
      : compact
        ? 1
        : isWhole
          ? 0
          : 2;

  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      maximumFractionDigits: maxDigits,
      minimumFractionDigits: compact ? 0 : isWhole ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(isWhole ? 0 : 2)}`;
  }
}

/**
 * Formats a YYYY-MM-DD date string for ledger day headers.
 */
export function formatLedgerDate(isoDate: string): string {
  const parsed = parseISO(isoDate);
  if (isToday(parsed)) return `Today — ${format(parsed, 'EEE, d MMM')}`;
  if (isYesterday(parsed)) return `Yesterday — ${format(parsed, 'EEE, d MMM')}`;
  return format(parsed, 'EEE, d MMM yyyy');
}

export function formatShortDate(isoDate: string): string {
  return format(parseISO(isoDate), 'd MMM');
}

export function toISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}
