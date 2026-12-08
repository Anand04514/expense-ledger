import { useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { EditorialChart, useChartThemeColors } from '../../components/EditorialChart';
import { formatCurrency } from '../../lib/formatters';
import type {
  CategorySlice,
  TimeSeriesData,
  TreemapNode,
} from '../../lib/aggregations';
import type { Expense, UserSettings } from '../../db/schema';

type ChartKind = 'bar' | 'line' | 'area' | 'pie';

function tooltipBase(colors: ReturnType<typeof useChartThemeColors>) {
  return {
    backgroundColor: colors.bgElevated,
    borderColor: colors.borderSubtle,
    borderWidth: 1,
    textStyle: {
      color: colors.inkPrimary,
      fontFamily: 'IBM Plex Sans, sans-serif',
      fontSize: 12,
    },
  };
}

export function SpendOverTimeChart({
  timeSeries,
  breakdown,
  settings,
  onSelectCategory,
}: {
  timeSeries: TimeSeriesData;
  breakdown: CategorySlice[];
  settings?: UserSettings;
  onSelectCategory?: (catId: string | null) => void;
}) {
  const [kind, setKind] = useState<ChartKind>('bar');
  const colors = useChartThemeColors();
  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const isEmpty = timeSeries.totals.every((t) => t === 0);

  const option = useMemo<EChartsOption>(() => {
    if (kind === 'pie') {
      return {
        tooltip: {
          ...tooltipBase(colors),
          trigger: 'item',
          formatter: (p: unknown) => {
            const item = p as { name: string; value: number; percent: number };
            return `<strong>${item.name}</strong><br/>${fmt(item.value)} (${item.percent}%)`;
          },
        },
        legend: {
          bottom: 0,
          textStyle: { color: colors.inkSecondary, fontSize: 11 },
          itemWidth: 10,
          itemHeight: 10,
        },
        series: [
          {
            type: 'pie',
            radius: ['42%', '70%'],
            center: ['50%', '44%'],
            itemStyle: { borderColor: colors.bgPaper, borderWidth: 2 },
            label: { color: colors.inkSecondary, fontSize: 11 },
            data: breakdown.map((b) => ({
              name: b.name,
              value: b.amount,
              categoryId: b.categoryId,
              itemStyle: { color: b.color },
            })),
          },
        ],
      };
    }

    const isBar = kind === 'bar';
    return {
      tooltip: {
        ...tooltipBase(colors),
        trigger: 'axis',
        axisPointer: { type: isBar ? 'shadow' : 'line' },
      },
      legend: {
        bottom: 0,
        type: 'scroll',
        textStyle: { color: colors.inkSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      grid: { top: 16, right: 12, bottom: 48, left: 52 },
      xAxis: {
        type: 'category',
        data: timeSeries.buckets,
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: {
          color: colors.inkMuted,
          fontSize: 11,
          formatter: (v: number) => fmtCompact(v),
        },
      },
      series: isBar
        ? timeSeries.series.map((s) => ({
            name: s.name,
            type: 'bar',
            stack: 'total',
            itemStyle: { color: s.color },
            emphasis: { focus: 'series' },
            data: s.data,
          }))
        : [
            {
              name: 'Total Spend',
              type: 'line',
              smooth: false,
              symbol: 'circle',
              symbolSize: 5,
              lineStyle: { color: colors.accent, width: 2 },
              itemStyle: { color: colors.accent },
              areaStyle: kind === 'area' ? { color: colors.accent, opacity: 0.14 } : undefined,
              data: timeSeries.totals,
            },
          ],
    };
  }, [kind, timeSeries, breakdown, colors, settings]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-mono-num text-xs font-semibold uppercase tracking-[0.12em] text-[var(--ink-secondary)]">
          Spend Over Time
        </h3>
        <div className="inline-flex border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          {(['bar', 'line', 'area', 'pie'] as ChartKind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`px-2.5 py-1 text-[11px] font-medium capitalize ${
                kind === k
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-paper)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {k}
            </button>
          ))}
        </div>
      </div>

      <EditorialChart
        option={option}
        height={290}
        isEmpty={isEmpty}
        ariaLabel="Spend over time chart"
        onEvents={
          kind === 'pie' && onSelectCategory
            ? {
                click: (params: unknown) => {
                  const p = params as { data?: { categoryId?: string } };
                  if (p.data?.categoryId) onSelectCategory(p.data.categoryId);
                },
              }
            : undefined
        }
      />
    </div>
  );
}

export function CategoryShareDonut({
  breakdown,
  selectedCategoryId,
  onSelectCategory,
  settings,
}: {
  breakdown: CategorySlice[];
  selectedCategoryId: string | null;
  onSelectCategory: (catId: string | null) => void;
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        ...tooltipBase(colors),
        trigger: 'item',
        formatter: (p: unknown) => {
          const item = p as { name: string; value: number; percent: number };
          return `<strong>${item.name}</strong><br/>${fmt(item.value)} (${item.percent}%)`;
        },
      },
      legend: {
        bottom: 0,
        type: 'scroll',
        textStyle: { color: colors.inkSecondary, fontSize: 11 },
        itemWidth: 10,
        itemHeight: 10,
      },
      series: [
        {
          type: 'pie',
          radius: ['46%', '72%'],
          center: ['50%', '43%'],
          itemStyle: { borderColor: colors.bgPaper, borderWidth: 2 },
          label: { show: false },
          data: breakdown.map((b) => ({
            name: b.name,
            value: b.amount,
            categoryId: b.categoryId,
            itemStyle: {
              color: b.color,
              opacity: selectedCategoryId && selectedCategoryId !== b.categoryId ? 0.35 : 1,
            },
          })),
        },
      ],
    }),
    [breakdown, selectedCategoryId, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={260}
      isEmpty={breakdown.length === 0}
      ariaLabel="Category share donut chart"
      onEvents={{
        click: (params: unknown) => {
          const p = params as { data?: { categoryId?: string } };
          const id = p.data?.categoryId;
          if (!id) return;
          onSelectCategory(selectedCategoryId === id ? null : id);
        },
      }}
    />
  );
}

export function CumulativePaceChart({
  labels,
  cumulative,
  pace,
  settings,
}: {
  labels: string[];
  cumulative: number[];
  pace: number[];
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { ...tooltipBase(colors), trigger: 'axis' },
      legend: {
        bottom: 0,
        textStyle: { color: colors.inkSecondary, fontSize: 11 },
      },
      grid: { top: 16, right: 16, bottom: 42, left: 54 },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: {
          color: colors.inkMuted,
          fontSize: 11,
          formatter: (v: number) => fmtCompact(v),
        },
      },
      series: [
        {
          name: 'Cumulative Spend',
          type: 'line',
          symbol: 'none',
          lineStyle: { color: colors.accent, width: 2.5 },
          areaStyle: { color: colors.accent, opacity: 0.12 },
          data: cumulative,
        },
        ...(pace.length > 0
          ? [
              {
                name: 'Budget Pace',
                type: 'line' as const,
                symbol: 'none',
                lineStyle: { color: colors.inkMuted, width: 1.5, type: 'dashed' as const },
                data: pace,
              },
            ]
          : []),
      ],
    }),
    [labels, cumulative, pace, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={260}
      isEmpty={cumulative.every((v) => v === 0)}
      ariaLabel="Cumulative monthly spend and budget pace"
    />
  );
}

export function YearlyHeatmapChart({
  data,
  year,
  settings,
}: {
  data: Array<[string, number]>;
  year: number;
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });
  const maxVal = Math.max(...data.map((d) => d[1]), 1000);

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        ...tooltipBase(colors),
        formatter: (p: unknown) => {
          const item = p as { value: [string, number] };
          return `<span class="font-mono-num">${item.value[0]}</span>: <strong>${fmt(
            item.value[1]
          )}</strong>`;
        },
      },
      visualMap: {
        min: 0,
        max: maxVal,
        type: 'piecewise',
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        inRange: { color: colors.heatmapScale },
        textStyle: { color: colors.inkMuted, fontSize: 10 },
      },
      calendar: {
        top: 24,
        left: 28,
        right: 12,
        bottom: 42,
        range: String(year),
        cellSize: ['auto', 14],
        splitLine: { show: true, lineStyle: { color: colors.borderSubtle, width: 1 } },
        itemStyle: { borderWidth: 2, borderColor: colors.bgPaper, color: colors.bgElevated },
        yearLabel: { show: false },
        monthLabel: { color: colors.inkSecondary, fontSize: 11 },
        dayLabel: { color: colors.inkMuted, fontSize: 10, firstDay: 1 },
      },
      series: [
        {
          type: 'heatmap',
          coordinateSystem: 'calendar',
          data,
        },
      ],
    }),
    [data, year, maxVal, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={200}
      isEmpty={data.length === 0}
      emptyMessage={`No expenses recorded in ${year}.`}
      ariaLabel={`Daily spend heatmap for ${year}`}
    />
  );
}

export function TopCategoriesBarChart({
  breakdown,
  settings,
}: {
  breakdown: CategorySlice[];
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const top = breakdown.slice(0, 8).reverse();
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { ...tooltipBase(colors), trigger: 'axis' },
      grid: { top: 8, right: 20, bottom: 24, left: 100 },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: { color: colors.inkMuted, fontSize: 10, formatter: (v: number) => fmtCompact(v) },
      },
      yAxis: {
        type: 'category',
        data: top.map((c) => c.name),
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkPrimary, fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 14,
          data: top.map((c) => ({
            value: c.amount,
            itemStyle: { color: c.color },
          })),
        },
      ],
    }),
    [top, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={260}
      isEmpty={top.length === 0}
      ariaLabel="Top categories ranked bar chart"
    />
  );
}

export function TopExpensesBarChart({
  expenses,
  categoryColors,
  settings,
}: {
  expenses: Expense[];
  categoryColors: Map<string, string>;
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const top = [...expenses].reverse();
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { ...tooltipBase(colors), trigger: 'axis' },
      grid: { top: 8, right: 20, bottom: 24, left: 130 },
      xAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: { color: colors.inkMuted, fontSize: 10, formatter: (v: number) => fmtCompact(v) },
      },
      yAxis: {
        type: 'category',
        data: top.map((e) =>
          e.description.length > 18 ? `${e.description.slice(0, 17)}…` : e.description
        ),
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkPrimary, fontSize: 11 },
      },
      series: [
        {
          type: 'bar',
          barWidth: 14,
          data: top.map((e) => ({
            value: e.amount,
            itemStyle: { color: categoryColors.get(e.categoryId) ?? colors.accent },
          })),
        },
      ],
    }),
    [top, categoryColors, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={260}
      isEmpty={top.length === 0}
      ariaLabel="Top 10 expenses ranked bar chart"
    />
  );
}

export function CategoryTreemapChart({
  data,
  settings,
}: {
  data: TreemapNode[];
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmt = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: {
        ...tooltipBase(colors),
        formatter: (p: unknown) => {
          const item = p as { name: string; value: number };
          return `<strong>${item.name}</strong><br/>${fmt(item.value)}`;
        },
      },
      series: [
        {
          type: 'treemap',
          roam: false,
          nodeClick: false,
          breadcrumb: { show: false },
          itemStyle: { borderColor: colors.bgPaper, borderWidth: 2, gapWidth: 1 },
          label: { show: true, formatter: '{b}', fontSize: 11 },
          data,
        },
      ],
    }),
    [data, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={270}
      isEmpty={data.length === 0}
      ariaLabel="Category and subcategory treemap"
    />
  );
}

export function PeriodComparisonChart({
  rows,
  settings,
}: {
  rows: Array<{ categoryName: string; color: string; current: number; previous: number }>;
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { ...tooltipBase(colors), trigger: 'axis' },
      legend: {
        bottom: 0,
        textStyle: { color: colors.inkSecondary, fontSize: 11 },
      },
      grid: { top: 14, right: 14, bottom: 42, left: 52 },
      xAxis: {
        type: 'category',
        data: rows.map((r) => r.categoryName),
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkMuted, fontSize: 10, rotate: 20 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: { color: colors.inkMuted, fontSize: 10, formatter: (v: number) => fmtCompact(v) },
      },
      series: [
        {
          name: 'This Month',
          type: 'bar',
          itemStyle: { color: colors.accent },
          data: rows.map((r) => r.current),
        },
        {
          name: 'Last Month',
          type: 'bar',
          itemStyle: { color: colors.borderStrong ?? colors.inkMuted },
          data: rows.map((r) => r.previous),
        },
      ],
    }),
    [rows, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={270}
      isEmpty={rows.length === 0}
      ariaLabel="This month versus last month category comparison"
    />
  );
}

export function WeekdayPatternChart({
  data,
  settings,
}: {
  data: Array<{ day: string; average: number }>;
  settings?: UserSettings;
}) {
  const colors = useChartThemeColors();
  const fmtCompact = (v: number) =>
    formatCurrency(v, { currency: settings?.currency, locale: settings?.locale, compact: true });

  const option = useMemo<EChartsOption>(
    () => ({
      tooltip: { ...tooltipBase(colors), trigger: 'axis' },
      grid: { top: 14, right: 12, bottom: 26, left: 50 },
      xAxis: {
        type: 'category',
        data: data.map((d) => d.day),
        axisLine: { lineStyle: { color: colors.borderSubtle } },
        axisLabel: { color: colors.inkSecondary, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        splitLine: { lineStyle: { color: colors.borderSubtle, type: 'dashed' } },
        axisLabel: { color: colors.inkMuted, fontSize: 10, formatter: (v: number) => fmtCompact(v) },
      },
      series: [
        {
          name: 'Daily Avg',
          type: 'bar',
          barWidth: '52%',
          itemStyle: { color: colors.accent },
          data: data.map((d) => d.average),
        },
      ],
    }),
    [data, colors, settings]
  );

  return (
    <EditorialChart
      option={option}
      height={240}
      isEmpty={data.every((d) => d.average === 0)}
      ariaLabel="Average spend by day of week"
    />
  );
}
