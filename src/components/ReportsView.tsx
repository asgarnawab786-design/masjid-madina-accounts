import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  Share2,
} from 'lucide-react';
import { getMonthKey, getTodayISO, LOGO_URL } from '../constants/defaults';
import type {
  MosqueProfile,
  OpeningBalanceSetting,
  ReportType,
  Transaction,
} from '../types/accounting';
import {
  buildLedgerWithRunningBalance,
  buildYearlyMonthlyBreakdown,
  calculateCategoryBreakdown,
  calculatePeriodSummary,
  getMonthBounds,
  getYearBounds,
} from '../utils/accounting';
import { exportReportToExcel } from '../utils/excel';
import {
  buildWhatsAppReportText,
  formatDisplayDate,
  formatLongUrduDate,
  formatPKR,
  formatUrduMonth,
  statusLabelUrdu,
} from '../utils/format';

interface ReportsViewProps {
  mosque: MosqueProfile;
  transactions: Transaction[];
  openingBalance: OpeningBalanceSetting;
  onNotify: (message: string, isError?: boolean) => void;
}

export function ReportsView({
  mosque,
  transactions,
  openingBalance,
  onNotify,
}: ReportsViewProps) {
  const [reportType, setReportType] = useState<ReportType>('monthly');
  const [dailyDate, setDailyDate] = useState(getTodayISO());
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [customStart, setCustomStart] = useState(`${getMonthKey()}-01`);
  const [customEnd, setCustomEnd] = useState(getTodayISO());

  const { startDate, endDate, title, periodLabel, fileSlug } = useMemo(() => {
    if (reportType === 'daily') {
      return {
        startDate: dailyDate,
        endDate: dailyDate,
        title: 'یومیہ حسابات رپورٹ',
        periodLabel: formatLongUrduDate(dailyDate),
        fileSlug: `daily-${dailyDate}`,
      };
    }
    if (reportType === 'monthly') {
      const bounds = getMonthBounds(selectedMonth);
      return {
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        title: 'ماہانہ حسابات رپورٹ',
        periodLabel: formatUrduMonth(selectedMonth),
        fileSlug: `monthly-${selectedMonth}`,
      };
    }
    if (reportType === 'yearly') {
      const bounds = getYearBounds(selectedYear);
      return {
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        title: 'سالانہ حسابات رپورٹ',
        periodLabel: `سال ${selectedYear}`,
        fileSlug: `yearly-${selectedYear}`,
      };
    }
    const s = customStart <= customEnd ? customStart : customEnd;
    const e = customStart <= customEnd ? customEnd : customStart;
    return {
      startDate: s,
      endDate: e,
      title: 'مخصوص مدت کی حسابات رپورٹ',
      periodLabel: `${formatDisplayDate(s)} تا ${formatDisplayDate(e)}`,
      fileSlug: `custom-${s}-to-${e}`,
    };
  }, [reportType, dailyDate, selectedMonth, selectedYear, customStart, customEnd]);

  const summary = useMemo(
    () => calculatePeriodSummary(transactions, openingBalance, startDate, endDate),
    [transactions, openingBalance, startDate, endDate]
  );

  const periodTransactions = useMemo(
    () => transactions.filter((tx) => tx.date >= startDate && tx.date <= endDate),
    [transactions, startDate, endDate]
  );

  const periodLedger = useMemo(
    () =>
      buildLedgerWithRunningBalance(
        periodTransactions,
        {
          ...openingBalance,
          amount: summary.previousBalance + summary.midPeriodOpeningAdjustment,
          date: startDate,
        },
        startDate
      ),
    [periodTransactions, openingBalance, summary.previousBalance, summary.midPeriodOpeningAdjustment, startDate]
  );

  const incomeCategories = useMemo(
    () => calculateCategoryBreakdown(periodTransactions, 'income'),
    [periodTransactions]
  );

  const expenseCategories = useMemo(
    () => calculateCategoryBreakdown(periodTransactions, 'expense'),
    [periodTransactions]
  );

  const yearlyBreakdown = useMemo(
    () =>
      reportType === 'yearly'
        ? buildYearlyMonthlyBreakdown(transactions, openingBalance, selectedYear)
        : undefined,
    [reportType, transactions, openingBalance, selectedYear]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear(), new Date().getFullYear() - 1]);
    for (const tx of transactions) {
      const y = Number(tx.date.slice(0, 4));
      if (Number.isFinite(y) && y > 2000) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [transactions]);

  const handlePrintPdf = () => {
    window.print();
  };

  const handleExportExcel = () => {
    try {
      exportReportToExcel({
        filename: `Masjid-Madina-${fileSlug}.xlsx`,
        mosque,
        title,
        periodLabel,
        summary,
        incomeCategories,
        expenseCategories,
        ledgerEntries: periodLedger,
        monthlyBreakdown: yearlyBreakdown,
      });
      onNotify('ایکسل (Excel) رپورٹ کامیابی سے ڈاؤن لوڈ ہو گئی۔');
    } catch {
      onNotify('ایکسل فائل تیار کرنے میں مسئلہ پیش آیا۔', true);
    }
  };

  const handleWhatsAppShare = async () => {
    const text = buildWhatsAppReportText({
      mosque,
      title,
      periodLabel,
      summary,
      incomeCategories,
      expenseCategories,
    });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${mosque.name} - ${title}`,
          text,
        });
        return;
      } catch {
        // User cancelled or share unsupported for text — fall back to WhatsApp link below
      }
    }

    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    onNotify('واٹس ایپ شیئر ونڈو کھول دی گئی ہے۔');
  };

  return (
    <div>
      {/* Controls (Hidden when printing A4 PDF) */}
      <div className="no-print">
        <header className="page-header">
          <div>
            <h1 className="page-title">مالیاتی رپورٹس</h1>
            <p className="page-desc">
              یومیہ، ماہانہ، سالانہ اور مخصوص تاریخ کی A4 پرنٹ ایبل PDF، Excel اور واٹس ایپ رپورٹس۔
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button id="report-print-btn" type="button" className="btn btn-primary" onClick={handlePrintPdf}>
              <Printer size={17} />
              <span>پرنٹ / PDF</span>
            </button>
            <button id="report-excel-btn" type="button" className="btn btn-gold" onClick={handleExportExcel}>
              <FileSpreadsheet size={17} />
              <span>Excel ایکسپورٹ</span>
            </button>
            <button id="report-whatsapp-btn" type="button" className="btn btn-whatsapp" onClick={handleWhatsAppShare}>
              <Share2 size={17} />
              <span>واٹس ایپ شیئر</span>
            </button>
          </div>
        </header>

        <section className="panel">
          <div className="tab-group" role="tablist" aria-label="رپورٹ کی اقسام">
            <button
              id="report-tab-daily"
              type="button"
              role="tab"
              aria-selected={reportType === 'daily'}
              className={`tab-btn ${reportType === 'daily' ? 'active' : ''}`}
              onClick={() => setReportType('daily')}
            >
              یومیہ رپورٹ
            </button>
            <button
              id="report-tab-monthly"
              type="button"
              role="tab"
              aria-selected={reportType === 'monthly'}
              className={`tab-btn ${reportType === 'monthly' ? 'active' : ''}`}
              onClick={() => setReportType('monthly')}
            >
              ماہانہ رپورٹ
            </button>
            <button
              id="report-tab-yearly"
              type="button"
              role="tab"
              aria-selected={reportType === 'yearly'}
              className={`tab-btn ${reportType === 'yearly' ? 'active' : ''}`}
              onClick={() => setReportType('yearly')}
            >
              سالانہ رپورٹ
            </button>
            <button
              id="report-tab-custom"
              type="button"
              role="tab"
              aria-selected={reportType === 'custom'}
              className={`tab-btn ${reportType === 'custom' ? 'active' : ''}`}
              onClick={() => setReportType('custom')}
            >
              مخصوص تاریخ کی رپورٹ
            </button>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'end' }}>
            {reportType === 'daily' && (
              <div className="form-field" style={{ minWidth: 200 }}>
                <label className="form-label" htmlFor="report-daily-date">تاریخ منتخب کریں</label>
                <input
                  id="report-daily-date"
                  type="date"
                  className="form-input form-input-num"
                  value={dailyDate}
                  onChange={(e) => setDailyDate(e.target.value)}
                />
              </div>
            )}

            {reportType === 'monthly' && (
              <div className="form-field" style={{ minWidth: 200 }}>
                <label className="form-label" htmlFor="report-month-input">مہینہ منتخب کریں</label>
                <input
                  id="report-month-input"
                  type="month"
                  className="form-input form-input-num"
                  value={selectedMonth}
                  onChange={(e) => {
                    if (e.target.value) setSelectedMonth(e.target.value);
                  }}
                />
              </div>
            )}

            {reportType === 'yearly' && (
              <div className="form-field" style={{ minWidth: 160 }}>
                <label className="form-label" htmlFor="report-year-select">سال منتخب کریں</label>
                <select
                  id="report-year-select"
                  className="form-select form-input-num"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {reportType === 'custom' && (
              <>
                <div className="form-field" style={{ minWidth: 190 }}>
                  <label className="form-label" htmlFor="report-custom-start">شروع کی تاریخ</label>
                  <input
                    id="report-custom-start"
                    type="date"
                    className="form-input form-input-num"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                  />
                </div>
                <div className="form-field" style={{ minWidth: 190 }}>
                  <label className="form-label" htmlFor="report-custom-end">آخری تاریخ</label>
                  <input
                    id="report-custom-end"
                    type="date"
                    className="form-input form-input-num"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Printable A4 Report Document */}
      <article className="report-sheet" id="printable-report-area">
        {/* Mosque Letterhead on EVERY Report */}
        <header className="report-letterhead">
          <div className="report-letterhead-main">
            <img src={LOGO_URL} alt={mosque.name} className="report-logo" />
            <div>
              <h2 className="report-mosque-name">{mosque.name}</h2>
              <p className="report-mosque-addr">{mosque.address}</p>
              {mosque.phone && (
                <p className="report-mosque-addr num" dir="ltr" style={{ textAlign: 'right' }}>
                  {mosque.phone}
                </p>
              )}
            </div>
          </div>
          <div className="report-meta">
            <div className="dir-ltr" style={{ fontWeight: 700, color: 'var(--emerald-800)' }}>
              {mosque.appName}
            </div>
            <div>تاریخ اجراء: {formatDisplayDate(getTodayISO())}</div>
            <div>کل اندراجات: {summary.transactionCount}</div>
          </div>
        </header>

        <div className="report-heading-bar">
          <h3>{title}</h3>
          <p>مدت: {periodLabel}</p>
        </div>

        {/* Summary KPI Boxes */}
        <div className="report-summary-grid">
          <div className="report-stat-box">
            <div className="label">پچھلا بقایا</div>
            <div className={`val ${summary.previousBalance < 0 ? 'text-deficit' : ''}`}>
              {formatPKR(summary.previousBalance)}
            </div>
          </div>
          <div className="report-stat-box">
            <div className="label">کل آمدن</div>
            <div className="val text-surplus">{formatPKR(summary.totalIncome)}</div>
          </div>
          <div className="report-stat-box">
            <div className="label">کل اخراجات</div>
            <div className="val text-deficit">{formatPKR(summary.totalExpenses)}</div>
          </div>
          <div
            className="report-stat-box"
            style={{
              background: summary.closingBalance < 0 ? 'var(--deficit-bg)' : 'var(--surplus-bg)',
              borderColor:
                summary.closingBalance < 0 ? 'var(--deficit-border)' : 'var(--surplus-border)',
            }}
          >
            <div className="label">اختتامی / موجودہ بقایا</div>
            <div className={`val ${summary.closingBalance < 0 ? 'text-deficit' : 'text-surplus'}`}>
              {formatPKR(summary.closingBalance)}
            </div>
            <div style={{ fontSize: '0.72rem', marginTop: 2 }}>
              {statusLabelUrdu(summary.status)}
            </div>
          </div>
        </div>

        {summary.midPeriodOpeningAdjustment !== 0 && (
          <p
            style={{
              fontSize: '0.82rem',
              color: 'var(--emerald-800)',
              marginBottom: 16,
              background: 'var(--gold-50)',
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid var(--gold-200)',
            }}
          >
            اس مدت کے دوران درج شدہ ابتدائی بقایا:{' '}
            <strong className="num" dir="ltr">
              {formatPKR(summary.midPeriodOpeningAdjustment)}
            </strong>
          </p>
        )}

        {/* Yearly Month-by-Month Breakdown */}
        {yearlyBreakdown && (
          <section style={{ marginBottom: 22 }}>
            <h4 style={{ fontSize: '1rem', color: 'var(--emerald-900)', marginBottom: 8 }}>
              ماہانہ خلاصہ ({selectedYear})
            </h4>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>مہینہ</th>
                    <th>آمدن</th>
                    <th>اخراجات</th>
                    <th>ماہانہ فرق</th>
                    <th>اختتامی بقایا</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyBreakdown.map((m) => (
                    <tr key={m.monthKey}>
                      <td>{m.label}</td>
                      <td className="num text-surplus" dir="ltr">
                        {formatPKR(m.income)}
                      </td>
                      <td className="num text-deficit" dir="ltr">
                        {formatPKR(m.expense)}
                      </td>
                      <td className={`num ${m.net < 0 ? 'text-deficit' : 'text-surplus'}`} dir="ltr">
                        {formatPKR(m.net)}
                      </td>
                      <td
                        className={`num ${m.closingBalance < 0 ? 'text-deficit' : 'text-surplus'}`}
                        dir="ltr"
                      >
                        {formatPKR(m.closingBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Category Summaries */}
        <div className="grid-equal-2">
          <div>
            <h4 style={{ fontSize: '0.96rem', color: 'var(--surplus)', marginBottom: 8 }}>
              آمدن کی تفصیل (مد کے لحاظ سے)
            </h4>
            {incomeCategories.length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>کوئی آمدن درج نہیں۔</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table" style={{ minWidth: 0 }}>
                  <thead>
                    <tr>
                      <th>زمرہ</th>
                      <th>تعداد</th>
                      <th>رقم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incomeCategories.map((c) => (
                      <tr key={c.category}>
                        <td>{c.category}</td>
                        <td className="num" dir="ltr">{c.count}</td>
                        <td className="num text-surplus" dir="ltr">{formatPKR(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h4 style={{ fontSize: '0.96rem', color: 'var(--deficit)', marginBottom: 8 }}>
              اخراجات کی تفصیل (مد کے لحاظ سے)
            </h4>
            {expenseCategories.length === 0 ? (
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>کوئی خرچ درج نہیں۔</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table" style={{ minWidth: 0 }}>
                  <thead>
                    <tr>
                      <th>زمرہ</th>
                      <th>تعداد</th>
                      <th>رقم</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenseCategories.map((c) => (
                      <tr key={c.category}>
                        <td>{c.category}</td>
                        <td className="num" dir="ltr">{c.count}</td>
                        <td className="num text-deficit" dir="ltr">{formatPKR(c.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Detailed Transactions Table */}
        <section style={{ marginTop: 18 }}>
          <h4 style={{ fontSize: '1rem', color: 'var(--emerald-900)', marginBottom: 8 }}>
            تفصیلی اندراجات ({periodLedger.length})
          </h4>
          {periodLedger.length === 0 ? (
            <div className="empty-state">منتخب مدت میں کوئی ٹرانزیکشن موجود نہیں ہے۔</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>تاریخ</th>
                    <th>قسم</th>
                    <th>نام / حوالہ</th>
                    <th>زمرہ</th>
                    <th>تفصیل</th>
                    <th>آمدن</th>
                    <th>اخراجات</th>
                    <th>بقایا</th>
                  </tr>
                </thead>
                <tbody>
                  {periodLedger.map((tx) => (
                    <tr key={tx.id}>
                      <td className="num" dir="ltr">{formatDisplayDate(tx.date)}</td>
                      <td>{tx.type === 'income' ? 'آمدن' : 'خرچ'}</td>
                      <td>{tx.name || '—'}</td>
                      <td>{tx.category}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{tx.description || '—'}</td>
                      <td className="num text-surplus" dir="ltr">
                        {tx.type === 'income' ? formatPKR(tx.amount) : '—'}
                      </td>
                      <td className="num text-deficit" dir="ltr">
                        {tx.type === 'expense' ? formatPKR(tx.amount) : '—'}
                      </td>
                      <td
                        className={`num ${tx.runningBalance < 0 ? 'text-deficit' : 'text-surplus'}`}
                        dir="ltr"
                      >
                        {formatPKR(tx.runningBalance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Official Signatures Footer */}
        <footer className="report-signatures">
          <div className="sig-line">دستخط خزانچی</div>
          <div className="sig-line">دستخط جنرل سیکرٹری</div>
          <div className="sig-line">دستخط صدر مسجد کمیٹی</div>
        </footer>
      </article>
    </div>
  );
}
