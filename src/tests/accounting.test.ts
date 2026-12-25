import { describe, expect, it } from 'vitest';
import {
  buildLedgerWithRunningBalance,
  buildYearlyMonthlyBreakdown,
  calculateCategoryBreakdown,
  calculateDashboardMetrics,
  calculatePeriodSummary,
  computeTransactionFingerprint,
  filterTransactions,
  findDuplicateTransaction,
  validateBackupSnapshot,
} from '../utils/accounting';
import { createSecuritySetting, isValidPinFormat, verifyPin } from '../utils/security';
import { buildWhatsAppReportText, formatPKR } from '../utils/format';
import type { OpeningBalanceSetting, Transaction } from '../types/accounting';
import { DEFAULT_MOSQUE_PROFILE } from '../constants/defaults';

function makeTx(
  id: string,
  type: 'income' | 'expense',
  date: string,
  amount: number,
  category: string,
  name: string,
  description = ''
): Transaction {
  return {
    id,
    type,
    date,
    name,
    category,
    amount,
    description,
    fingerprint: computeTransactionFingerprint({ type, date, name, category, amount, description }),
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
  };
}

describe('Accounting Engine & Carry-Forward Logic', () => {
  const opening: OpeningBalanceSetting = {
    amount: 100000,
    date: '2026-01-01',
    note: 'Opening cash',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  const txs: Transaction[] = [
    makeTx('1', 'income', '2026-01-05', 30000, 'جمعہ کا چندہ', 'نمازی حضرات', 'پہلا جمعہ'),
    makeTx('2', 'expense', '2026-01-10', 25000, 'امام صاحب کی تنخواہ', 'مولانا صاحب'),
    makeTx('3', 'income', '2026-02-06', 40000, 'سولر فنڈ', 'حاجی اسلم'),
    makeTx('4', 'expense', '2026-02-15', 75000, 'تعمیراتی کام', 'ٹھیکیدار'),
    makeTx('5', 'expense', '2026-03-02', 90000, 'تعمیراتی کام', 'ماربل کام'),
  ];

  it('computes Balance = Previous Balance + Income - Expenses accurately', () => {
    const jan = calculatePeriodSummary(txs, opening, '2026-01-01', '2026-01-31');
    expect(jan.previousBalance).toBe(100000);
    expect(jan.totalIncome).toBe(30000);
    expect(jan.totalExpenses).toBe(25000);
    expect(jan.closingBalance).toBe(105000);
    expect(jan.status).toBe('surplus');
  });

  it('carries forward previous month closing balance to next month opening balance seamlessly', () => {
    const jan = calculatePeriodSummary(txs, opening, '2026-01-01', '2026-01-31');
    const feb = calculatePeriodSummary(txs, opening, '2026-02-01', '2026-02-28');
    const mar = calculatePeriodSummary(txs, opening, '2026-03-01', '2026-03-31');

    expect(feb.previousBalance).toBe(jan.closingBalance);
    expect(feb.closingBalance).toBe(105000 + 40000 - 75000);
    expect(feb.closingBalance).toBe(70000);
    expect(feb.status).toBe('surplus');

    expect(mar.previousBalance).toBe(feb.closingBalance);
    expect(mar.closingBalance).toBe(70000 - 90000);
    expect(mar.closingBalance).toBe(-20000);
    expect(mar.status).toBe('deficit');
  });

  it('computes dashboard all-time and monthly KPIs accurately', () => {
    const metrics = calculateDashboardMetrics(txs, opening, '2026-02');
    expect(metrics.totalIncomeAllTime).toBe(70000);
    expect(metrics.totalExpensesAllTime).toBe(190000);
    expect(metrics.currentBalance).toBe(100000 + 70000 - 190000);
    expect(metrics.currentBalance).toBe(-20000);
    expect(metrics.balanceStatus).toBe('deficit');
    expect(metrics.previousMonthBalance).toBe(105000);
    expect(metrics.monthlyIncome).toBe(40000);
    expect(metrics.monthlyExpenses).toBe(75000);
    expect(metrics.monthlyClosingBalance).toBe(70000);
  });

  it('calculates chronological running balance in ledger', () => {
    const ledger = buildLedgerWithRunningBalance(txs, opening);
    expect(ledger[0].runningBalance).toBe(130000);
    expect(ledger[1].runningBalance).toBe(105000);
    expect(ledger[2].runningBalance).toBe(145000);
    expect(ledger[3].runningBalance).toBe(70000);
    expect(ledger[4].runningBalance).toBe(-20000);
  });

  it('detects duplicate transactions ignoring extra whitespace', () => {
    const dup = findDuplicateTransaction(txs, {
      type: 'income',
      date: '2026-01-05',
      amount: 30000,
      category: 'جمعہ کا چندہ',
      name: '  نمازی   حضرات ',
      description: 'پہلا جمعہ',
    });
    expect(dup?.id).toBe('1');

    // Editing the same record should NOT be flagged as duplicate of itself
    const selfEdit = findDuplicateTransaction(
      txs,
      {
        type: 'income',
        date: '2026-01-05',
        amount: 30000,
        category: 'جمعہ کا چندہ',
        name: 'نمازی حضرات',
        description: 'پہلا جمعہ',
      },
      '1'
    );
    expect(selfEdit).toBeUndefined();
  });

  it('builds category breakdowns and percentages', () => {
    const incBreakdown = calculateCategoryBreakdown(txs, 'income');
    expect(incBreakdown).toHaveLength(2);
    expect(incBreakdown[0].category).toBe('سولر فنڈ');
    expect(incBreakdown[0].amount).toBe(40000);
  });

  it('builds 12-month yearly breakdown with continuous balances', () => {
    const yearly = buildYearlyMonthlyBreakdown(txs, opening, 2026);
    expect(yearly).toHaveLength(12);
    expect(yearly[0].closingBalance).toBe(105000);
    expect(yearly[1].closingBalance).toBe(70000);
    expect(yearly[2].closingBalance).toBe(-20000);
    expect(yearly[11].closingBalance).toBe(-20000);
  });

  it('filters transactions by name, date range, type, and category', () => {
    expect(filterTransactions(txs, { type: 'income' })).toHaveLength(2);
    expect(filterTransactions(txs, { search: 'حاجی' })).toHaveLength(1);
    expect(filterTransactions(txs, { category: 'تعمیراتی کام' })).toHaveLength(2);
    expect(
      filterTransactions(txs, { startDate: '2026-02-01', endDate: '2026-02-28' })
    ).toHaveLength(2);
  });

  it('validates backup snapshots strictly', () => {
    expect(validateBackupSnapshot(null).valid).toBe(false);
    expect(validateBackupSnapshot({ transactions: [] }).valid).toBe(false);
    expect(
      validateBackupSnapshot({
        app: 'Masjid Madina Accounts',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        mosqueProfile: DEFAULT_MOSQUE_PROFILE,
        openingBalance: opening,
        categories: [],
        transactions: txs,
      }).valid
    ).toBe(true);
  });
});

describe('Security & Formatting', () => {
  it('hashes and verifies admin PIN properly', async () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('12')).toBe(false);
    expect(isValidPinFormat('abcd')).toBe(false);

    const setting = await createSecuritySetting('4826', false);
    expect(setting.pinHash).not.toBe('4826');
    expect(await verifyPin('4826', setting)).toBe(true);
    expect(await verifyPin('1234', setting)).toBe(false);
  });

  it('formats PKR currency and WhatsApp summary with mosque identity', () => {
    expect(formatPKR(125000)).toBe('Rs. 125,000');
    expect(formatPKR(-5000)).toBe('Rs. -5,000');

    const text = buildWhatsAppReportText({
      mosque: DEFAULT_MOSQUE_PROFILE,
      title: 'ماہانہ رپورٹ',
      periodLabel: 'فروری 2026',
      summary: {
        startDate: '2026-02-01',
        endDate: '2026-02-28',
        previousBalance: 105000,
        midPeriodOpeningAdjustment: 0,
        totalIncome: 40000,
        totalExpenses: 75000,
        netChange: -35000,
        closingBalance: 70000,
        status: 'surplus',
        transactionCount: 2,
        incomeCount: 1,
        expenseCount: 1,
      },
      incomeCategories: [{ category: 'سولر فنڈ', amount: 40000, count: 1, percentage: 100 }],
      expenseCategories: [{ category: 'تعمیراتی کام', amount: 75000, count: 1, percentage: 100 }],
    });

    expect(text).toContain('جامع مسجد مدینہ');
    expect(text).toContain('چک نمبر 3/4 ایل، اوکاڑہ');
    expect(text).toContain('Rs. 70,000');
  });
});
