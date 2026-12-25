import { URDU_MONTHS } from '../constants/defaults';
import type {
  CategoryBreakdownItem,
  MosqueProfile,
  PeriodSummary,
  Transaction,
} from '../types/accounting';

const pkrFormatter = new Intl.NumberFormat('en-PK', {
  maximumFractionDigits: 0,
});

export function formatPKR(amount: number, showSign = false): string {
  const rounded = Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
  const abs = Math.abs(rounded);
  const formatted = Number.isInteger(abs)
    ? pkrFormatter.format(abs)
    : abs.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (rounded < 0) return `Rs. -${formatted}`;
  if (showSign && rounded > 0) return `Rs. +${formatted}`;
  return `Rs. ${formatted}`;
}

export function formatPlainNumber(amount: number): string {
  const rounded = Math.round((Number.isFinite(amount) ? amount : 0) * 100) / 100;
  return Number.isInteger(rounded)
    ? pkrFormatter.format(rounded)
    : rounded.toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatUrduMonth(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  const monthName = URDU_MONTHS[m - 1] ?? mStr;
  return `${monthName} ${yStr}`;
}

export function formatUrduShortMonth(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const m = Number(mStr);
  const monthName = URDU_MONTHS[m - 1] ?? mStr;
  return `${monthName} ${yStr.slice(2)}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}-${m}-${y}`;
}

export function formatLongUrduDate(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  const monthName = URDU_MONTHS[Number(m) - 1] ?? m;
  return `${Number(d)} ${monthName} ${y}`;
}

export function statusLabelUrdu(status: 'surplus' | 'deficit' | 'balanced'): string {
  if (status === 'surplus') return 'فاضل رقم (منافع)';
  if (status === 'deficit') return 'خسارہ (کمی)';
  return 'برابر (صفر)';
}

export function buildWhatsAppReportText(params: {
  mosque: MosqueProfile;
  title: string;
  periodLabel: string;
  summary: PeriodSummary;
  incomeCategories: CategoryBreakdownItem[];
  expenseCategories: CategoryBreakdownItem[];
}): string {
  const { mosque, title, periodLabel, summary, incomeCategories, expenseCategories } = params;
  const lines: string[] = [
    `*${mosque.name}*`,
    `${mosque.address}`,
    `━━━━━━━━━━━━━━━━`,
    `*${title}*`,
    `مدت: ${periodLabel}`,
    `━━━━━━━━━━━━━━━━`,
    `پچھلا بقایا: ${formatPKR(summary.previousBalance)}`,
  ];

  if (summary.midPeriodOpeningAdjustment !== 0) {
    lines.push(`ابتدائی بقایا اندراج: ${formatPKR(summary.midPeriodOpeningAdjustment)}`);
  }

  lines.push(
    `کل آمدن: ${formatPKR(summary.totalIncome)}`,
    `کل اخراجات: ${formatPKR(summary.totalExpenses)}`,
    `موجودہ / اختتامی بقایا: ${formatPKR(summary.closingBalance)}`,
    `حیثیت: ${statusLabelUrdu(summary.status)}`
  );

  if (incomeCategories.length > 0) {
    lines.push('', `*آمدن کی تفصیل:*`);
    for (const item of incomeCategories.slice(0, 6)) {
      lines.push(`• ${item.category}: ${formatPKR(item.amount)}`);
    }
  }

  if (expenseCategories.length > 0) {
    lines.push('', `*اخراجات کی تفصیل:*`);
    for (const item of expenseCategories.slice(0, 6)) {
      lines.push(`• ${item.category}: ${formatPKR(item.amount)}`);
    }
  }

  lines.push(
    '',
    `تعداد اندراجات: ${summary.transactionCount}`,
    `تیار کردہ: ${mosque.appName}`,
    `تاریخ: ${formatDisplayDate(new Date().toISOString().slice(0, 10))}`
  );

  return lines.join('\n');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function sanitizeCsvTransactionsCount(transactions: Transaction[]): number {
  return transactions.length;
}
