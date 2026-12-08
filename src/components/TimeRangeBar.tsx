import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';
import { parseISO } from 'date-fns';
import { getPeriodRange, type TimeRangeMode } from '../lib/aggregations';
import { useAppStore } from '../store/useAppStore';

interface TimeRangeBarProps {
  weekStartDay?: 0 | 1;
}

const MODES: { id: TimeRangeMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'custom', label: 'Custom' },
];

export function TimeRangeBar({ weekStartDay = 1 }: TimeRangeBarProps) {
  const rangeMode = useAppStore((s) => s.rangeMode);
  const setRangeMode = useAppStore((s) => s.setRangeMode);
  const anchorDateIso = useAppStore((s) => s.anchorDateIso);
  const shiftPeriod = useAppStore((s) => s.shiftPeriod);
  const jumpToToday = useAppStore((s) => s.jumpToToday);
  const customRange = useAppStore((s) => s.customRange);
  const setCustomRange = useAppStore((s) => s.setCustomRange);

  const range = getPeriodRange(rangeMode, parseISO(anchorDateIso), weekStartDay, customRange);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
      {/* Mode selector */}
      <div
        role="tablist"
        aria-label="Time range"
        className="inline-flex border border-[var(--border-strong)] bg-[var(--bg-elevated)]"
      >
        {MODES.map((m) => {
          const active = rangeMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRangeMode(m.id)}
              className={`px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 ${
                active
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-paper)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Period navigation or Custom date inputs */}
      {rangeMode === 'custom' ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            aria-label="Start date"
            value={customRange.startIso}
            onChange={(e) => setCustomRange({ ...customRange, startIso: e.target.value })}
            className="font-mono-num rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 text-xs"
          />
          <span className="text-[var(--ink-muted)]">to</span>
          <input
            type="date"
            aria-label="End date"
            value={customRange.endIso}
            onChange={(e) => setCustomRange({ ...customRange, endIso: e.target.value })}
            className="font-mono-num rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-paper)] px-2 py-1 text-xs"
          />
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous period"
            className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono-num min-w-[140px] text-center text-xs font-semibold text-[var(--ink-primary)] sm:min-w-[170px]">
            {range.label}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Next period"
            className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 text-[var(--ink-primary)] hover:bg-[var(--bg-surface)]"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={jumpToToday}
            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            <Calendar className="h-3 w-3" />
            <span>Today</span>
          </button>
        </div>
      )}
    </div>
  );
}
