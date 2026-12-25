import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  FileText,
  History,
  Lock,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LOGO_URL } from '../constants/defaults';
import type {
  ActivePage,
  CategoryBreakdownItem,
  DashboardMetrics,
  MonthlySeriesPoint,
  MosqueProfile,
  Transaction,
} from '../types/accounting';
import {
  formatDisplayDate,
  formatPKR,
  formatUrduMonth,
  statusLabelUrdu,
} from '../utils/format';

interface DashboardViewProps {
  mosque: MosqueProfile;
  metrics: DashboardMetrics;
  monthlyTrend: MonthlySeriesPoint[];
  incomeBreakdown: CategoryBreakdownItem[];
  recentTransactions: Transaction[];
  selectedMonth: string;
  onChangeMonth: (monthKey: string) => void;
  onNavigate: (page: ActivePage) => void;
  isAdmin: boolean;
  onRequestLogin: () => void;
}

export function DashboardView({
  mosque,
  metrics,
  monthlyTrend,
  incomeBreakdown,
  recentTransactions,
  selectedMonth,
  onChangeMonth,
  onNavigate,
  isAdmin,
  onRequestLogin,
}: DashboardViewProps) {
  const monthLabel = formatUrduMonth(selectedMonth);
  const balanceIsDeficit = metrics.currentBalance < 0;
  const prevIsDeficit = metrics.previousMonthBalance < 0;

  return (
    <div>
      {/* Hero Banner with Mosque Identity & Islamic Geometric Ornament */}
      <section className="hero-banner">
        <svg className="hero-ornament" viewBox="0 0 200 200" fill="none" aria-hidden="true">
          <path
            d="M100 10 L125 65 L185 65 L138 100 L160 160 L100 125 L40 160 L62 100 L15 65 L75 65 Z"
            stroke="#D4AF37"
            strokeWidth="3"
          />
          <circle cx="100" cy="100" r="68" stroke="#D4AF37" strokeWidth="2" />
          <circle cx="100" cy="100" r="46" stroke="#D4AF37" strokeWidth="1.5" />
        </svg>

        <div className="hero-identity">
          <img src={LOGO_URL} alt={mosque.name} className="hero-logo" />
          <div>
            <h1 className="hero-title">{mosque.name}</h1>
            <div className="hero-subtitle">
              <span>{mosque.address}</span>
              <span aria-hidden="true">•</span>
              <span className="dir-ltr">{mosque.appName}</span>
            </div>
          </div>
        </div>

        <div className="hero-controls">
          <label className="month-picker-wrap" htmlFor="dashboard-month-picker">
            <Calendar size={16} />
            <span style={{ fontSize: '0.82rem' }}>مہینہ:</span>
            <input
              id="dashboard-month-picker"
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) onChangeMonth(e.target.value);
              }}
            />
          </label>
        </div>
      </section>

      {/* Quick Actions */}
      <div className="quick-actions">
        <button
          id="quick-add-income-btn"
          type="button"
          className="btn btn-primary"
          onClick={() => (isAdmin ? onNavigate('income') : onRequestLogin())}
        >
          <PlusCircle size={18} />
          <span>آمدن درج کریں</span>
        </button>
        <button
          id="quick-add-expense-btn"
          type="button"
          className="btn btn-secondary"
          onClick={() => (isAdmin ? onNavigate('expenses') : onRequestLogin())}
        >
          <ArrowDownCircle size={18} />
          <span>اخراجات درج کریں</span>
        </button>
        <button
          id="quick-reports-btn"
          type="button"
          className="btn btn-gold"
          onClick={() => onNavigate('reports')}
        >
          <FileText size={18} />
          <span>رپورٹ اور پرنٹ</span>
        </button>
        {!isAdmin && (
          <button
            id="quick-unlock-btn"
            type="button"
            className="btn btn-secondary"
            onClick={onRequestLogin}
          >
            <Lock size={16} />
            <span>ایڈمن لاگ ان</span>
          </button>
        )}
      </div>

      {/* 6 Required Dashboard KPI Cards */}
      <section className="kpi-grid" aria-label="اہم مالیاتی اعداد و شمار">
        <article
          className={`kpi-card ${balanceIsDeficit ? 'kpi-card-deficit' : 'kpi-card-featured'}`}
        >
          <div className="kpi-top">
            <span className="kpi-label">موجودہ بقایا</span>
            <div className={`kpi-icon ${balanceIsDeficit ? 'kpi-icon-deficit' : 'kpi-icon-surplus'}`}>
              <Wallet size={20} />
            </div>
          </div>
          <div
            id="kpi-current-balance"
            className={`kpi-value ${balanceIsDeficit ? 'kpi-value-deficit' : 'kpi-value-surplus'}`}
          >
            {formatPKR(metrics.currentBalance)}
          </div>
          <div className="kpi-foot">
            <span className={`status-tag ${balanceIsDeficit ? 'status-deficit' : 'status-surplus'}`}>
              {balanceIsDeficit ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
              {statusLabelUrdu(metrics.balanceStatus)}
            </span>
            <span>ابتدائی بقایا + آمدن − اخراجات</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">پچھلا بقایا</span>
            <div className="kpi-icon kpi-icon-gold">
              <History size={20} />
            </div>
          </div>
          <div
            id="kpi-previous-balance"
            className={`kpi-value ${prevIsDeficit ? 'kpi-value-deficit' : 'kpi-value-neutral'}`}
          >
            {formatPKR(metrics.previousMonthBalance)}
          </div>
          <div className="kpi-foot">
            <span>{monthLabel} سے قبل منتقل شدہ</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">کل آمدن</span>
            <div className="kpi-icon kpi-icon-surplus">
              <ArrowUpCircle size={20} />
            </div>
          </div>
          <div id="kpi-total-income" className="kpi-value kpi-value-surplus">
            {formatPKR(metrics.totalIncomeAllTime)}
          </div>
          <div className="kpi-foot">
            <span>مجموعی تمام ریکارڈ</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">کل اخراجات</span>
            <div className="kpi-icon kpi-icon-deficit">
              <ArrowDownCircle size={20} />
            </div>
          </div>
          <div id="kpi-total-expenses" className="kpi-value kpi-value-deficit">
            {formatPKR(metrics.totalExpensesAllTime)}
          </div>
          <div className="kpi-foot">
            <span>مجموعی تمام اخراجات</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">ماہانہ آمدن</span>
            <div className="kpi-icon kpi-icon-emerald">
              <TrendingUp size={20} />
            </div>
          </div>
          <div id="kpi-monthly-income" className="kpi-value kpi-value-surplus">
            {formatPKR(metrics.monthlyIncome)}
          </div>
          <div className="kpi-foot">
            <span>برائے {monthLabel}</span>
          </div>
        </article>

        <article className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">ماہانہ اخراجات</span>
            <div className="kpi-icon kpi-icon-deficit">
              <TrendingDown size={20} />
            </div>
          </div>
          <div id="kpi-monthly-expenses" className="kpi-value kpi-value-deficit">
            {formatPKR(metrics.monthlyExpenses)}
          </div>
          <div className="kpi-foot">
            <span>برائے {monthLabel}</span>
            <span
              className={`status-tag ${
                metrics.monthlyNetChange < 0 ? 'status-deficit' : 'status-surplus'
              }`}
            >
              ماہانہ بچت:{' '}
              <span className="num" dir="ltr">
                {formatPKR(metrics.monthlyNetChange)}
              </span>
            </span>
          </div>
        </article>
      </section>

      {/* Analytics Row */}
      <div className="grid-2">
        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">گزشتہ 6 ماہ: آمدن بمقابلہ اخراجات</h2>
            <span className="status-tag status-gold">{monthLabel}</span>
          </div>
          <div className="chart-container-ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 6, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4ebe6" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#495d54', fontSize: 12 }} />
                <YAxis
                  tick={{ fill: '#495d54', fontSize: 11 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    formatPKR(Number(value ?? 0)),
                    name === 'income' ? 'آمدن' : 'اخراجات',
                  ]}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #d4af37',
                    direction: 'rtl',
                    textAlign: 'right',
                    fontFamily: 'var(--font-urdu)',
                  }}
                />
                <Legend
                  formatter={(value) => (value === 'income' ? 'آمدن' : 'اخراجات')}
                  wrapperStyle={{ paddingTop: 8, fontFamily: 'var(--font-urdu)' }}
                />
                <Bar dataKey="income" name="income" fill="#0B4C36" radius={[6, 6, 0, 0]} />
                <Bar dataKey="expense" name="expense" fill="#C43E3E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">آمدن کے اہم ذرائع</h2>
            <span className="status-tag status-surplus">{monthLabel}</span>
          </div>
          {incomeBreakdown.length === 0 ? (
            <div className="empty-state">اس مہینے میں کوئی آمدن درج نہیں کی گئی۔</div>
          ) : (
            <div className="cat-list">
              {incomeBreakdown.slice(0, 6).map((item) => (
                <div key={item.category}>
                  <div className="cat-item-top">
                    <span>{item.category}</span>
                    <span className="num text-surplus" dir="ltr">
                      {formatPKR(item.amount)} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="cat-bar-track">
                    <div
                      className="cat-bar-fill cat-bar-income"
                      style={{ width: `${Math.min(100, Math.max(4, item.percentage))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-header">
          <h2 className="panel-title">حالیہ اندراجات</h2>
          <button
            id="view-all-records-btn"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('records')}
          >
            مکمل ریکارڈ دیکھیں
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="empty-state">ابھی تک کوئی ٹرانزیکشن درج نہیں کی گئی۔</div>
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
                  <th>رقم</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="num" dir="ltr">
                      {formatDisplayDate(tx.date)}
                    </td>
                    <td>
                      <span
                        className={`status-tag ${
                          tx.type === 'income' ? 'status-surplus' : 'status-deficit'
                        }`}
                      >
                        {tx.type === 'income' ? 'آمدن' : 'خرچ'}
                      </span>
                    </td>
                    <td>{tx.name || '—'}</td>
                    <td>{tx.category}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{tx.description || '—'}</td>
                    <td
                      className={`num ${tx.type === 'income' ? 'text-surplus' : 'text-deficit'}`}
                      dir="ltr"
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatPKR(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
