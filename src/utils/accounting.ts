import { getMonthKey, shiftMonthKey } from '../constants/defaults';
import type {
  AppDatabaseSnapshot,
  CategoryBreakdownItem,
  CategoryItem,
  DashboardMetrics,
  LedgerEntry,
  MonthlySeriesPoint,
  OpeningBalanceSetting,
  PeriodSummary,
  Transaction,
  TransactionInput,
  TransactionType,
} from '../types/accounting';
import { formatUrduShortMonth } from './format';

/** Normalizes text for reliable duplicate detection across whitespace & casing. */
export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/** Deterministic duplicate-prevention fingerprint for a transaction. */
export function computeTransactionFingerprint(input: {
  type: TransactionType;
  date: string;
  name: string;
  category: string;
  amount: number;
  description: string;
}): string {
  return [
    input.type,
    input.date.trim(),
    normalizeText(input.category),
    roundMoney(input.amount).toFixed(2),
    normalizeText(input.name),
    normalizeText(input.description),
  ].join('|');
}

export function findDuplicateTransaction(
  transactions: Transaction[],
  input: TransactionInput,
  excludeId?: string
): Transaction | undefined {
  const fp = computeTransactionFingerprint(input);
  return transactions.find((tx) => tx.id !== excludeId && tx.fingerprint === fp);
}

export function getMonthBounds(monthKey: string): { startDate: string; endDate: string } {
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function getYearBounds(year: number): { startDate: string; endDate: string } {
  return {
    startDate: `${year}-01-01`,
    endDate: `${year}-12-31`,
  };
}

export function getBalanceStatus(value: number): 'surplus' | 'deficit' | 'balanced' {
  const rounded = roundMoney(value);
  if (rounded > 0) return 'surplus';
  if (rounded < 0) return 'deficit';
  return 'balanced';
}

export function sortTransactionsChronological(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    const dateCmp = a.date.localeCompare(b.date);
    if (dateCmp !== 0) return dateCmp;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function sortTransactionsNewestFirst(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Calculates exact balance carried forward and period summary.
 * Invariant: closingBalance === previousBalance + midPeriodOpeningAdjustment + totalIncome - totalExpenses
 * And for consecutive months where OB.date <= first month start:
 * closingBalance(M) === previousBalance(M + 1).
 */
export function calculatePeriodSummary(
  transactions: Transaction[],
  openingBalance: OpeningBalanceSetting,
  startDate: string,
  endDate: string
): PeriodSummary {
  const obDate = openingBalance.date || '0000-01-01';
  const obAmount = roundMoney(openingBalance.amount);

  let priorIncome = 0;
  let priorExpenses = 0;
  let totalIncome = 0;
  let totalExpenses = 0;
  let incomeCount = 0;
  let expenseCount = 0;

  for (const tx of transactions) {
    const amt = roundMoney(tx.amount);
    if (tx.date < startDate) {
      if (tx.type === 'income') priorIncome += amt;
      else priorExpenses += amt;
    } else if (tx.date >= startDate && tx.date <= endDate) {
      if (tx.type === 'income') {
        totalIncome += amt;
        incomeCount += 1;
      } else {
        totalExpenses += amt;
        expenseCount += 1;
      }
    }
  }

  const openingBeforePeriod = obDate <= startDate ? obAmount : 0;
  const midPeriodOpeningAdjustment =
    obDate > startDate && obDate <= endDate ? obAmount : 0;

  const previousBalance = roundMoney(openingBeforePeriod + priorIncome - priorExpenses);
  const inc = roundMoney(totalIncome);
  const exp = roundMoney(totalExpenses);
  const netChange = roundMoney(inc - exp);
  const closingBalance = roundMoney(previousBalance + midPeriodOpeningAdjustment + netChange);

  return {
    startDate,
    endDate,
    previousBalance,
    midPeriodOpeningAdjustment,
    totalIncome: inc,
    totalExpenses: exp,
    netChange,
    closingBalance,
    status: getBalanceStatus(closingBalance),
    transactionCount: incomeCount + expenseCount,
    incomeCount,
    expenseCount,
  };
}

export function calculateDashboardMetrics(
  transactions: Transaction[],
  openingBalance: OpeningBalanceSetting,
  selectedMonth = getMonthKey()
): DashboardMetrics {
  let totalIncomeAllTime = 0;
  let totalExpensesAllTime = 0;

  for (const tx of transactions) {
    if (tx.type === 'income') totalIncomeAllTime += roundMoney(tx.amount);
    else totalExpensesAllTime += roundMoney(tx.amount);
  }

  const ob = roundMoney(openingBalance.amount);
  const totalInc = roundMoney(totalIncomeAllTime);
  const totalExp = roundMoney(totalExpensesAllTime);
  const currentBalance = roundMoney(ob + totalInc - totalExp);

  const { startDate, endDate } = getMonthBounds(selectedMonth);
  const monthSummary = calculatePeriodSummary(transactions, openingBalance, startDate, endDate);

  return {
    totalIncomeAllTime: totalInc,
    totalExpensesAllTime: totalExp,
    openingBalanceAmount: ob,
    currentBalance,
    selectedMonth,
    previousMonthBalance: monthSummary.previousBalance,
    monthlyIncome: monthSummary.totalIncome,
    monthlyExpenses: monthSummary.totalExpenses,
    monthlyClosingBalance: monthSummary.closingBalance,
    monthlyNetChange: monthSummary.netChange,
    balanceStatus: getBalanceStatus(currentBalance),
    monthlyStatus: getBalanceStatus(monthSummary.closingBalance),
  };
}

export function buildLedgerWithRunningBalance(
  transactions: Transaction[],
  openingBalance: OpeningBalanceSetting,
  periodStartDate?: string
): LedgerEntry[] {
  const ordered = sortTransactionsChronological(transactions);
  let balance = 0;
  let obApplied = false;

  const obDate = openingBalance.date || '0000-01-01';
  const obAmount = roundMoney(openingBalance.amount);

  if (periodStartDate && obDate <= periodStartDate) {
    balance += obAmount;
    obApplied = true;
  }

  const entries: LedgerEntry[] = [];
  for (const tx of ordered) {
    if (!obApplied && tx.date >= obDate) {
      balance += obAmount;
      obApplied = true;
    }
    if (tx.type === 'income') balance = roundMoney(balance + tx.amount);
    else balance = roundMoney(balance - tx.amount);

    entries.push({
      ...tx,
      runningBalance: balance,
    });
  }

  return entries;
}

export function calculateCategoryBreakdown(
  transactions: Transaction[],
  type: TransactionType
): CategoryBreakdownItem[] {
  const map = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.type !== type) continue;
    const prev = map.get(tx.category) ?? { amount: 0, count: 0 };
    const amt = roundMoney(tx.amount);
    map.set(tx.category, { amount: roundMoney(prev.amount + amt), count: prev.count + 1 });
    grandTotal += amt;
  }

  const items: CategoryBreakdownItem[] = [];
  for (const [category, val] of map.entries()) {
    items.push({
      category,
      amount: val.amount,
      count: val.count,
      percentage: grandTotal > 0 ? Math.round((val.amount / grandTotal) * 1000) / 10 : 0,
    });
  }

  return items.sort((a, b) => b.amount - a.amount);
}

export function buildMonthlyTrend(
  transactions: Transaction[],
  openingBalance: OpeningBalanceSetting,
  anchorMonth = getMonthKey(),
  monthsCount = 6
): MonthlySeriesPoint[] {
  const points: MonthlySeriesPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i -= 1) {
    const key = shiftMonthKey(anchorMonth, -i);
    const { startDate, endDate } = getMonthBounds(key);
    const summary = calculatePeriodSummary(transactions, openingBalance, startDate, endDate);
    points.push({
      monthKey: key,
      label: formatUrduShortMonth(key),
      income: summary.totalIncome,
      expense: summary.totalExpenses,
      net: summary.netChange,
      closingBalance: summary.closingBalance,
    });
  }
  return points;
}

export function buildYearlyMonthlyBreakdown(
  transactions: Transaction[],
  openingBalance: OpeningBalanceSetting,
  year: number
): MonthlySeriesPoint[] {
  const points: MonthlySeriesPoint[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const key = `${year}-${String(m).padStart(2, '0')}`;
    const { startDate, endDate } = getMonthBounds(key);
    const summary = calculatePeriodSummary(transactions, openingBalance, startDate, endDate);
    points.push({
      monthKey: key,
      label: formatUrduShortMonth(key),
      income: summary.totalIncome,
      expense: summary.totalExpenses,
      net: summary.netChange,
      closingBalance: summary.closingBalance,
    });
  }
  return points;
}

export function filterTransactions(
  transactions: Transaction[],
  filters: {
    search?: string;
    type?: 'all' | TransactionType;
    category?: string;
    startDate?: string;
    endDate?: string;
  }
): Transaction[] {
  const q = normalizeText(filters.search ?? '');
  return transactions.filter((tx) => {
    if (filters.type && filters.type !== 'all' && tx.type !== filters.type) return false;
    if (filters.category && filters.category !== 'all' && tx.category !== filters.category) {
      return false;
    }
    if (filters.startDate && tx.date < filters.startDate) return false;
    if (filters.endDate && tx.date > filters.endDate) return false;

    if (q) {
      const hay = [tx.name, tx.category, tx.description, tx.date, tx.receiptNo ?? '']
        .map(normalizeText)
        .join(' ');
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function validateBackupSnapshot(raw: unknown): {
  valid: boolean;
  error?: string;
  snapshot?: AppDatabaseSnapshot;
} {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'بیک اپ فائل درست JSON فارمیٹ میں نہیں ہے۔' };
  }
  const obj = raw as Partial<AppDatabaseSnapshot>;
  if (!Array.isArray(obj.transactions) || !Array.isArray(obj.categories)) {
    return { valid: false, error: 'بیک اپ فائل میں ٹرانزیکشنز یا زمرہ جات کا ڈیٹا موجود نہیں ہے۔' };
  }
  if (!obj.openingBalance || typeof obj.openingBalance.amount !== 'number') {
    return { valid: false, error: 'بیک اپ فائل میں ابتدائی بقایا کی معلومات درست نہیں ہیں۔' };
  }
  if (!obj.mosqueProfile || typeof obj.mosqueProfile.name !== 'string') {
    return { valid: false, error: 'بیک اپ فائل میں مسجد کی معلومات درست نہیں ہیں۔' };
  }

  for (const tx of obj.transactions) {
    if (
      !tx ||
      typeof tx.id !== 'string' ||
      (tx.type !== 'income' && tx.type !== 'expense') ||
      typeof tx.date !== 'string' ||
      typeof tx.amount !== 'number' ||
      !Number.isFinite(tx.amount) ||
      tx.amount <= 0 ||
      typeof tx.category !== 'string'
    ) {
      return { valid: false, error: 'بیک اپ فائل میں ایک یا زیادہ ٹرانزیکشنز نامکمل یا غلط ہیں۔' };
    }
  }

  for (const cat of obj.categories as CategoryItem[]) {
    if (!cat || typeof cat.name !== 'string' || (cat.type !== 'income' && cat.type !== 'expense')) {
      return { valid: false, error: 'بیک اپ فائل میں زمرہ جات کا ڈیٹا درست نہیں ہے۔' };
    }
  }

  return { valid: true, snapshot: obj as AppDatabaseSnapshot };
}
