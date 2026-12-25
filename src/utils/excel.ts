import * as XLSX from 'xlsx';
import type {
  CategoryBreakdownItem,
  LedgerEntry,
  MonthlySeriesPoint,
  MosqueProfile,
  PeriodSummary,
} from '../types/accounting';
import { formatDisplayDate, statusLabelUrdu } from './format';

export function exportReportToExcel(params: {
  filename: string;
  mosque: MosqueProfile;
  title: string;
  periodLabel: string;
  summary: PeriodSummary;
  incomeCategories: CategoryBreakdownItem[];
  expenseCategories: CategoryBreakdownItem[];
  ledgerEntries: LedgerEntry[];
  monthlyBreakdown?: MonthlySeriesPoint[];
}): void {
  const {
    filename,
    mosque,
    title,
    periodLabel,
    summary,
    incomeCategories,
    expenseCategories,
    ledgerEntries,
    monthlyBreakdown,
  } = params;

  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const summaryRows: Array<Array<string | number>> = [
    ['مسجد کا نام', mosque.name],
    ['پتہ', mosque.address],
    ['ایپلیکیشن', mosque.appName],
    ['رپورٹ کا عنوان', title],
    ['مدت', periodLabel],
    ['تیار کردہ تاریخ', formatDisplayDate(new Date().toISOString().slice(0, 10))],
    [],
    ['مالیاتی خلاصہ', 'رقم (PKR)'],
    ['پچھلا بقایا', summary.previousBalance],
  ];

  if (summary.midPeriodOpeningAdjustment !== 0) {
    summaryRows.push(['ابتدائی بقایا اندراج', summary.midPeriodOpeningAdjustment]);
  }

  summaryRows.push(
    ['کل آمدن', summary.totalIncome],
    ['کل اخراجات', summary.totalExpenses],
    ['اختتامی / موجودہ بقایا', summary.closingBalance],
    ['مالی حیثیت', statusLabelUrdu(summary.status)],
    ['آمدن کے اندراجات کی تعداد', summary.incomeCount],
    ['اخراجات کے اندراجات کی تعداد', summary.expenseCount],
    ['کل اندراجات', summary.transactionCount]
  );

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'خلاصہ');

  // Sheet 2: Transactions Ledger
  const txRows: Array<Array<string | number>> = [
    [mosque.name, mosque.address, title, periodLabel],
    [],
    ['تاریخ', 'قسم', 'رسید نمبر', 'نام / حوالہ', 'زمرہ', 'تفصیل', 'آمدن (PKR)', 'خرچ (PKR)', 'بقایا (PKR)'],
    ...ledgerEntries.map((tx) => [
      formatDisplayDate(tx.date),
      tx.type === 'income' ? 'آمدن' : 'اخراجات',
      tx.receiptNo ?? '',
      tx.name,
      tx.category,
      tx.description,
      tx.type === 'income' ? tx.amount : 0,
      tx.type === 'expense' ? tx.amount : 0,
      tx.runningBalance,
    ]),
  ];
  const txSheet = XLSX.utils.aoa_to_sheet(txRows);
  txSheet['!cols'] = [
    { wch: 14 },
    { wch: 12 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 32 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, txSheet, 'تفصیلی ریکارڈ');

  // Sheet 3: Category Breakdown
  const catRows: Array<Array<string | number>> = [
    ['قسم', 'زمرہ', 'تعداد', 'رقم (PKR)', 'فیصد'],
    ...incomeCategories.map((c) => ['آمدن', c.category, c.count, c.amount, `${c.percentage}%`]),
    ...expenseCategories.map((c) => ['اخراجات', c.category, c.count, c.amount, `${c.percentage}%`]),
  ];
  const catSheet = XLSX.utils.aoa_to_sheet(catRows);
  catSheet['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 10 }, { wch: 16 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, catSheet, 'زمرہ جات');

  // Sheet 4 (Optional for Yearly Report): Monthly Breakdown
  if (monthlyBreakdown && monthlyBreakdown.length > 0) {
    const monthlyRows: Array<Array<string | number>> = [
      ['مہینہ', 'آمدن (PKR)', 'اخراجات (PKR)', 'خالص تبدیلی (PKR)', 'اختتامی بقایا (PKR)'],
      ...monthlyBreakdown.map((m) => [m.label, m.income, m.expense, m.net, m.closingBalance]),
    ];
    const monthlySheet = XLSX.utils.aoa_to_sheet(monthlyRows);
    monthlySheet['!cols'] = [
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 18 },
    ];
    XLSX.utils.book_append_sheet(wb, monthlySheet, 'ماہانہ جائزہ');
  }

  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
