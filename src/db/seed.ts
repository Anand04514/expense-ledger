import { subDays, format, getDay, getDate } from 'date-fns';
import { db, type Category, type Subcategory, type Expense, type Budget, type UserSettings } from './schema';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-food', name: 'Food', color: '#c24d2c', order: 0, archived: false, isDefault: true },
  { id: 'cat-transport', name: 'Transport', color: '#2b5b84', order: 1, archived: false, isDefault: true },
  { id: 'cat-bills', name: 'Rent & Bills', color: '#4a5568', order: 2, archived: false, isDefault: true },
  { id: 'cat-groceries', name: 'Groceries', color: '#2e6f40', order: 3, archived: false, isDefault: true },
  { id: 'cat-shopping', name: 'Shopping', color: '#8c4a6b', order: 4, archived: false, isDefault: true },
  { id: 'cat-health', name: 'Health', color: '#1d7874', order: 5, archived: false, isDefault: true },
  { id: 'cat-entertainment', name: 'Entertainment', color: '#a86c16', order: 6, archived: false, isDefault: true },
  { id: 'cat-education', name: 'Education', color: '#5b4b8a', order: 7, archived: false, isDefault: true },
  { id: 'cat-travel', name: 'Travel', color: '#a65e2e', order: 8, archived: false, isDefault: true },
  { id: 'cat-misc', name: 'Misc', color: '#6e675c', order: 9, archived: false, isDefault: true },
];

export const DEFAULT_SUBCATEGORIES: Subcategory[] = [
  { id: 'sub-delivery', categoryId: 'cat-food', name: 'Delivery', archived: false },
  { id: 'sub-dining', categoryId: 'cat-food', name: 'Dining Out', archived: false },
  { id: 'sub-coffee', categoryId: 'cat-food', name: 'Coffee & Tea', archived: false },
  { id: 'sub-cab', categoryId: 'cat-transport', name: 'Cab & Auto', archived: false },
  { id: 'sub-transit', categoryId: 'cat-transport', name: 'Metro & Transit', archived: false },
  { id: 'sub-fuel', categoryId: 'cat-transport', name: 'Fuel', archived: false },
  { id: 'sub-rent', categoryId: 'cat-bills', name: 'Rent', archived: false },
  { id: 'sub-utilities', categoryId: 'cat-bills', name: 'Utilities & Wifi', archived: false },
  { id: 'sub-produce', categoryId: 'cat-groceries', name: 'Fresh Produce', archived: false },
  { id: 'sub-pantry', categoryId: 'cat-groceries', name: 'Pantry & Dairy', archived: false },
  { id: 'sub-apparel', categoryId: 'cat-shopping', name: 'Apparel', archived: false },
  { id: 'sub-home', categoryId: 'cat-shopping', name: 'Home & Gear', archived: false },
  { id: 'sub-pharmacy', categoryId: 'cat-health', name: 'Pharmacy', archived: false },
  { id: 'sub-fitness', categoryId: 'cat-health', name: 'Fitness', archived: false },
  { id: 'sub-streaming', categoryId: 'cat-entertainment', name: 'Streaming & Media', archived: false },
  { id: 'sub-events', categoryId: 'cat-entertainment', name: 'Cinema & Events', archived: false },
  { id: 'sub-books', categoryId: 'cat-education', name: 'Books & Courses', archived: false },
  { id: 'sub-flights', categoryId: 'cat-travel', name: 'Flights & Rail', archived: false },
  { id: 'sub-stays', categoryId: 'cat-travel', name: 'Stays', archived: false },
];

export const DEFAULT_SETTINGS: UserSettings = {
  id: 'user',
  currency: 'INR',
  locale: 'en-IN',
  weekStartDay: 1,
  theme: 'light',
};

export const DEFAULT_BUDGETS: Budget[] = [
  { id: 'overall', monthlyLimit: 55000 },
  { id: 'cat-food', categoryId: 'cat-food', monthlyLimit: 10000 },
  { id: 'cat-transport', categoryId: 'cat-transport', monthlyLimit: 4500 },
  { id: 'cat-groceries', categoryId: 'cat-groceries', monthlyLimit: 7000 },
  { id: 'cat-shopping', categoryId: 'cat-shopping', monthlyLimit: 6000 },
];

/** Deterministic mulberry32 PRNG so demo data is realistic and repeatable */
function createRng(seed: number) {
  let a = seed;
  return function next() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SampleTemplate {
  desc: string;
  categoryId: string;
  subcategoryId?: string;
  min: number;
  max: number;
  payment: string;
  weekendBoost?: boolean;
}

const DAILY_TEMPLATES: SampleTemplate[] = [
  { desc: 'Blue Tokai iced pour over', categoryId: 'cat-food', subcategoryId: 'sub-coffee', min: 190, max: 320, payment: 'UPI' },
  { desc: 'Swiggy lunch bowl', categoryId: 'cat-food', subcategoryId: 'sub-delivery', min: 240, max: 480, payment: 'UPI' },
  { desc: 'Zomato biryani dinner', categoryId: 'cat-food', subcategoryId: 'sub-delivery', min: 310, max: 620, payment: 'UPI', weekendBoost: true },
  { desc: 'Third Wave cappuccino', categoryId: 'cat-food', subcategoryId: 'sub-coffee', min: 210, max: 360, payment: 'Card' },
  { desc: 'Corner darshini masala dosa', categoryId: 'cat-food', subcategoryId: 'sub-dining', min: 85, max: 180, payment: 'UPI' },
  { desc: 'Dinner at Burma Burma', categoryId: 'cat-food', subcategoryId: 'sub-dining', min: 950, max: 1850, payment: 'Card', weekendBoost: true },
  { desc: 'Uber auto to office', categoryId: 'cat-transport', subcategoryId: 'sub-cab', min: 110, max: 240, payment: 'UPI' },
  { desc: 'Namma Metro card topup', categoryId: 'cat-transport', subcategoryId: 'sub-transit', min: 200, max: 500, payment: 'UPI' },
  { desc: 'Ola cab to Indiranagar', categoryId: 'cat-transport', subcategoryId: 'sub-cab', min: 180, max: 380, payment: 'UPI', weekendBoost: true },
  { desc: 'Shell petrol refill', categoryId: 'cat-transport', subcategoryId: 'sub-fuel', min: 900, max: 1600, payment: 'Card' },
  { desc: 'BigBasket fresh vegetables', categoryId: 'cat-groceries', subcategoryId: 'sub-produce', min: 420, max: 950, payment: 'UPI' },
  { desc: 'Blinkit milk bread eggs', categoryId: 'cat-groceries', subcategoryId: 'sub-pantry', min: 180, max: 450, payment: 'UPI' },
  { desc: 'Nature Basket pantry stock', categoryId: 'cat-groceries', subcategoryId: 'sub-pantry', min: 650, max: 1450, payment: 'Card', weekendBoost: true },
  { desc: 'Apollo pharmacy vitamins', categoryId: 'cat-health', subcategoryId: 'sub-pharmacy', min: 250, max: 780, payment: 'UPI' },
  { desc: 'PVR IMAX movie tickets', categoryId: 'cat-entertainment', subcategoryId: 'sub-events', min: 520, max: 1100, payment: 'Card', weekendBoost: true },
  { desc: 'Uniqlo cotton tees', categoryId: 'cat-shopping', subcategoryId: 'sub-apparel', min: 990, max: 2490, payment: 'Card', weekendBoost: true },
  { desc: 'Amazon desk lamp & cables', categoryId: 'cat-shopping', subcategoryId: 'sub-home', min: 450, max: 1650, payment: 'Card' },
  { desc: 'Blossom Book House paperbacks', categoryId: 'cat-education', subcategoryId: 'sub-books', min: 380, max: 1150, payment: 'UPI', weekendBoost: true },
  { desc: 'Dry cleaning & laundry', categoryId: 'cat-misc', min: 180, max: 420, payment: 'Cash' },
];

export function generateDemoExpenses(referenceDate = new Date()): Expense[] {
  const rng = createRng(20261204);
  const expenses: Expense[] = [];
  let seq = 1;

  for (let daysAgo = 364; daysAgo >= 0; daysAgo--) {
    const day = subDays(referenceDate, daysAgo);
    const isoDate = format(day, 'yyyy-MM-dd');
    const dayOfMonth = getDate(day);
    const dow = getDay(day); // 0 Sun .. 6 Sat
    const isWeekend = dow === 0 || dow === 6;

    // Monthly fixed bills on specific days
    if (dayOfMonth === 1) {
      expenses.push({
        id: `demo-${seq++}`,
        amount: 22000,
        description: 'Monthly apartment rent',
        categoryId: 'cat-bills',
        subcategoryId: 'sub-rent',
        date: isoDate,
        paymentMethod: 'Bank Transfer',
        createdAt: day.getTime() + 9 * 3600_000,
        updatedAt: day.getTime() + 9 * 3600_000,
        isDemo: true,
      });
    }
    if (dayOfMonth === 5) {
      expenses.push({
        id: `demo-${seq++}`,
        amount: 999,
        description: 'ACT Fibernet broadband',
        categoryId: 'cat-bills',
        subcategoryId: 'sub-utilities',
        date: isoDate,
        paymentMethod: 'UPI',
        createdAt: day.getTime() + 10 * 3600_000,
        updatedAt: day.getTime() + 10 * 3600_000,
        isDemo: true,
      });
    }
    if (dayOfMonth === 10) {
      expenses.push({
        id: `demo-${seq++}`,
        amount: Math.round(1350 + rng() * 650),
        description: 'BESCOM electricity bill',
        categoryId: 'cat-bills',
        subcategoryId: 'sub-utilities',
        date: isoDate,
        paymentMethod: 'UPI',
        createdAt: day.getTime() + 11 * 3600_000,
        updatedAt: day.getTime() + 11 * 3600_000,
        isDemo: true,
      });
    }
    if (dayOfMonth === 15) {
      expenses.push({
        id: `demo-${seq++}`,
        amount: 649,
        description: 'Netflix & Spotify subscriptions',
        categoryId: 'cat-entertainment',
        subcategoryId: 'sub-streaming',
        date: isoDate,
        paymentMethod: 'Card',
        createdAt: day.getTime() + 8 * 3600_000,
        updatedAt: day.getTime() + 8 * 3600_000,
        isDemo: true,
      });
    }

    // Occasional travel spike (~every 45 days)
    if (daysAgo % 47 === 12) {
      expenses.push({
        id: `demo-${seq++}`,
        amount: Math.round(4200 + rng() * 3800),
        description: 'IndiGo weekend flight booking',
        categoryId: 'cat-travel',
        subcategoryId: 'sub-flights',
        date: isoDate,
        paymentMethod: 'Card',
        createdAt: day.getTime() + 16 * 3600_000,
        updatedAt: day.getTime() + 16 * 3600_000,
        isDemo: true,
      });
    }

    // Daily variable transactions (1–3 on weekdays, 2–4 on weekends)
    const count = isWeekend
      ? 2 + Math.floor(rng() * 3)
      : rng() < 0.15
        ? 0
        : 1 + Math.floor(rng() * 2);

    for (let i = 0; i < count; i++) {
      const pool = isWeekend
        ? DAILY_TEMPLATES
        : DAILY_TEMPLATES.filter((t) => !t.weekendBoost || rng() < 0.35);
      const tpl = pool[Math.floor(rng() * pool.length)];
      const rawAmount = tpl.min + rng() * (tpl.max - tpl.min);
      const amount = Math.round(rawAmount / 5) * 5;
      const hourOffset = 8 + Math.floor(rng() * 13);

      expenses.push({
        id: `demo-${seq++}`,
        amount,
        description: tpl.desc,
        categoryId: tpl.categoryId,
        subcategoryId: tpl.subcategoryId,
        date: isoDate,
        paymentMethod: tpl.payment,
        createdAt: day.getTime() + hourOffset * 3600_000 + i * 60_000,
        updatedAt: day.getTime() + hourOffset * 3600_000 + i * 60_000,
        isDemo: true,
      });
    }
  }

  return expenses;
}

export async function ensureDefaultData(): Promise<void> {
  const catCount = await db.categories.count();
  if (catCount === 0) {
    await db.categories.bulkPut(DEFAULT_CATEGORIES);
    await db.subcategories.bulkPut(DEFAULT_SUBCATEGORIES);
  }

  const settings = await db.settings.get('user');
  if (!settings) {
    await db.settings.put(DEFAULT_SETTINGS);
  }

  const budgetCount = await db.budgets.count();
  if (budgetCount === 0) {
    await db.budgets.bulkPut(DEFAULT_BUDGETS);
  }

  const expenseCount = await db.expenses.count();
  if (expenseCount === 0) {
    const demo = generateDemoExpenses();
    await db.expenses.bulkPut(demo);
  }
}

export async function loadDemoData(): Promise<number> {
  await clearDemoData();
  const demo = generateDemoExpenses();
  await db.expenses.bulkPut(demo);
  return demo.length;
}

export async function clearDemoData(): Promise<void> {
  await db.expenses.where('isDemo').equals(1 as unknown as number).delete().catch(async () => {
    // Fallback for boolean indexed values in IndexedDB
    const demoIds = (await db.expenses.toArray())
      .filter((e) => e.isDemo)
      .map((e) => e.id);
    if (demoIds.length > 0) {
      await db.expenses.bulkDelete(demoIds);
    }
  });
}
