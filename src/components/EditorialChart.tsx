import { useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';

interface EditorialChartProps {
  option: EChartsOption;
  height?: number;
  isEmpty?: boolean;
  emptyMessage?: string;
  onEvents?: Record<string, (params: unknown) => void>;
  ariaLabel?: string;
}

export function useChartThemeColors() {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-theme') === 'dark';

  return useMemo(
    () => ({
      inkPrimary: isDark ? '#ede8de' : '#171614',
      inkSecondary: isDark ? '#b0a89b' : '#57524a',
      inkMuted: isDark ? '#8c8478' : '#6e675c',
      borderSubtle: isDark ? '#332f29' : '#ddd6c8',
      borderStrong: isDark ? '#524b42' : '#b8afa0',
      bgElevated: isDark ? '#25221e' : '#fbf9f5',
      bgPaper: isDark ? '#141311' : '#f7f4ee',
      accent: isDark ? '#e06348' : '#b83b24',
      heatmapScale: isDark
        ? ['#25221e', '#59332a', '#8c4433', '#bf543b', '#e06348']
        : ['#efeae0', '#f0cfc6', '#df9b89', '#cb6951', '#b83b24'],
    }),
    [isDark]
  );
}

export function EditorialChart({
  option,
  height = 280,
  isEmpty = false,
  emptyMessage = 'No expenses recorded in this period.',
  onEvents,
  ariaLabel,
}: EditorialChartProps) {
  if (isEmpty) {
    return (
      <div
        role="img"
        aria-label={ariaLabel ?? emptyMessage}
        style={{ height }}
        className="flex items-center justify-center border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/30 px-4 text-center"
      >
        <p className="text-sm text-[var(--ink-muted)]">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div role="img" aria-label={ariaLabel} className="w-full min-w-0">
      <ReactECharts
        option={option}
        style={{ height, width: '100%' }}
        notMerge
        lazyUpdate
        onEvents={onEvents}
      />
    </div>
  );
}
