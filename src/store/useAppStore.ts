import { create } from 'zustand';
import { format, parseISO } from 'date-fns';
import { shiftAnchorDate, type CustomDateRange, type TimeRangeMode } from '../lib/aggregations';

export type AppRoute = 'dashboard' | 'expenses' | 'insights' | 'categories' | 'settings' | 'styleguide';

export interface ToastItem {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface AppState {
  route: AppRoute;
  setRoute: (route: AppRoute) => void;

  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>, durationMs?: number) => void;
  dismissToast: (id: string) => void;

  editingExpenseId: string | null;
  setEditingExpenseId: (id: string | null) => void;

  isAddModalOpen: boolean;
  setAddModalOpen: (open: boolean) => void;

  quickAddFocusCount: number;
  triggerQuickAddFocus: () => void;

  selectedCategoryFilter: string | null;
  setSelectedCategoryFilter: (catId: string | null) => void;

  rangeMode: TimeRangeMode;
  setRangeMode: (mode: TimeRangeMode) => void;
  anchorDateIso: string;
  shiftPeriod: (delta: -1 | 1) => void;
  jumpToToday: () => void;
  customRange: CustomDateRange;
  setCustomRange: (range: CustomDateRange) => void;
}

export function routeFromPath(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  switch (clean) {
    case '/expenses':
      return 'expenses';
    case '/insights':
      return 'insights';
    case '/categories':
      return 'categories';
    case '/settings':
      return 'settings';
    case '/styleguide':
      return 'styleguide';
    default:
      return 'dashboard';
  }
}

export function pathFromRoute(route: AppRoute): string {
  return route === 'dashboard' ? '/' : `/${route}`;
}

export const useAppStore = create<AppState>((set) => ({
  route: typeof window !== 'undefined' ? routeFromPath(window.location.pathname) : 'dashboard',
  setRoute: (route) => {
    if (typeof window !== 'undefined') {
      const target = pathFromRoute(route);
      if (window.location.pathname !== target) {
        window.history.pushState({}, '', target);
      }
    }
    set({ route });
  },

  toasts: [],
  addToast: (toast, durationMs = 5000) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { ...toast, id }] }));
    if (durationMs > 0) {
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, durationMs);
    }
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  editingExpenseId: null,
  setEditingExpenseId: (editingExpenseId) => set({ editingExpenseId }),

  isAddModalOpen: false,
  setAddModalOpen: (isAddModalOpen) => set({ isAddModalOpen }),

  quickAddFocusCount: 0,
  triggerQuickAddFocus: () => set((s) => ({ quickAddFocusCount: s.quickAddFocusCount + 1 })),

  selectedCategoryFilter: null,
  setSelectedCategoryFilter: (selectedCategoryFilter) => set({ selectedCategoryFilter }),

  rangeMode: 'month',
  setRangeMode: (rangeMode) => set({ rangeMode }),
  anchorDateIso: format(new Date(), 'yyyy-MM-dd'),
  shiftPeriod: (delta) =>
    set((s) => ({
      anchorDateIso: format(
        shiftAnchorDate(s.rangeMode, parseISO(s.anchorDateIso), delta),
        'yyyy-MM-dd'
      ),
    })),
  jumpToToday: () => set({ anchorDateIso: format(new Date(), 'yyyy-MM-dd') }),
  customRange: {
    startIso: format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd'),
    endIso: format(new Date(), 'yyyy-MM-dd'),
  },
  setCustomRange: (customRange) => set({ customRange }),
}));
