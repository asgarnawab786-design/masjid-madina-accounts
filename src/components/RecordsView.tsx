import { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActivePage,
  CategoryItem,
  MosqueProfile,
  OpeningBalanceSetting,
  Transaction,
  TransactionType,
} from '../types/accounting';
import {
  buildLedgerWithRunningBalance,
  calculateCategoryBreakdown,
  calculatePeriodSummary,
  filterTransactions,
} from '../utils/accounting';
import { exportReportToExcel } from '../utils/excel';
import { formatDisplayDate, formatPKR } from '../utils/format';

interface RecordsViewProps {
  mosque: MosqueProfile;
  transactions: Transaction[];
  categories: CategoryItem[];
  openingBalance: OpeningBalanceSetting;
  isAdmin: boolean;
  onRequestLogin: () => void;
  onDeleteRequest: (tx: Transaction) => void;
  onAddCategory: (type: TransactionType, name: string) => Promise<CategoryItem>;
  onDeleteCategory: (id: string) => Promise<void>;
  onNavigate: (page: ActivePage) => void;
}

export function RecordsView({
  mosque,
  transactions,
  categories,
  openingBalance,
  isAdmin,
  onRequestLogin,
  onDeleteRequest,
  onAddCategory,
  onDeleteCategory,
  onNavigate,
}: RecordsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [newCatType, setNewCatType] = useState<TransactionType>('income');
  const [newCatName, setNewCatName] = useState('');
  const [catMessage, setCatMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const visibleCategories = useMemo(() => {
    if (typeFilter === 'all') return categories;
    return categories.filter((c) => c.type === typeFilter);
  }, [categories, typeFilter]);

  const fullLedger = useMemo(
    () => buildLedgerWithRunningBalance(transactions, openingBalance),
    [transactions, openingBalance]
  );

  const filteredLedger = useMemo(() => {
    const allowedIds = new Set(
      filterTransactions(transactions, {
        search,
        type: typeFilter,
        category: categoryFilter,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      }).map((t) => t.id)
    );
    return fullLedger.filter((entry) => allowedIds.has(entry.id)).reverse();
  }, [fullLedger, transactions, search, typeFilter, categoryFilter, startDate, endDate]);

  const filteredTotals = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const row of filteredLedger) {
      if (row.type === 'income') inc += row.amount;
      else exp += row.amount;
    }
    return { income: inc, expense: exp, net: inc - exp };
  }, [filteredLedger]);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const handleExport = () => {
    const sDate = startDate || '2000-01-01';
    const eDate = endDate || new Date().toISOString().slice(0, 10);
    const matchingTxs = filteredLedger.slice().reverse();
    exportReportToExcel({
      filename: `Masjid-Madina-Records-${new Date().toISOString().slice(0, 10)}.xlsx`,
      mosque,
      title: 'مکمل لین دین کا ریکارڈ',
      periodLabel:
        startDate || endDate
          ? `${startDate ? formatDisplayDate(startDate) : 'شروع'} تا ${endDate ? formatDisplayDate(endDate) : 'آج'}`
          : 'تمام ریکارڈ',
      summary: calculatePeriodSummary(matchingTxs, openingBalance, sDate, eDate),
      incomeCategories: calculateCategoryBreakdown(matchingTxs, 'income'),
      expenseCategories: calculateCategoryBreakdown(matchingTxs, 'expense'),
      ledgerEntries: matchingTxs,
    });
  };

  const handleAddCat = async () => {
    if (!isAdmin) {
      onRequestLogin();
      return;
    }
    setCatMessage(null);
    if (!newCatName.trim()) {
      setCatMessage({ kind: 'err', text: 'براہ کرم نئے زمرے کا نام لکھیں۔' });
      return;
    }
    try {
      const added = await onAddCategory(newCatType, newCatName);
      setNewCatName('');
      setCatMessage({ kind: 'ok', text: `زمرہ "${added.name}" کامیابی سے شامل کر دیا گیا۔` });
    } catch (err) {
      setCatMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'زمرہ شامل کرنے میں مسئلہ پیش آیا۔',
      });
    }
  };

  const handleDeleteCat = async (id: string) => {
    if (!isAdmin) {
      onRequestLogin();
      return;
    }
    setCatMessage(null);
    try {
      await onDeleteCategory(id);
      setCatMessage({ kind: 'ok', text: 'کسٹم زمرہ حذف کر دیا گیا۔' });
    } catch (err) {
      setCatMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'زمرہ حذف نہیں ہو سکا۔',
      });
    }
  };

  const incomeCats = categories.filter((c) => c.type === 'income');
  const expenseCats = categories.filter((c) => c.type === 'expense');

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">مکمل ریکارڈ اور کھاتہ</h1>
          <p className="page-desc">
            نام، تاریخ، رقم یا زمرہ کے لحاظ سے تلاش، فلٹر اور چلتا ہوا بقایا دیکھیں۔
          </p>
        </div>
        <button id="records-export-excel-btn" type="button" className="btn btn-primary" onClick={handleExport}>
          <FileSpreadsheet size={18} />
          <span>ایکسپورت ٹو ایکسل (Excel)</span>
        </button>
      </header>

      {/* Filter Panel */}
      <section className="panel">
        <div className="filters-bar">
          <div className="form-field">
            <label className="form-label" htmlFor="records-search">تلاش کریں</label>
            <div className="search-wrap">
              <Search size={16} />
              <input
                id="records-search"
                type="text"
                className="form-input"
                placeholder="نام، زمرہ، تاریخ یا تفصیل..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="records-type-filter">قسم</label>
            <select
              id="records-type-filter"
              className="form-select"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as 'all' | TransactionType);
                setCategoryFilter('all');
              }}
            >
              <option value="all">تمام اندراجات</option>
              <option value="income">صرف آمدن</option>
              <option value="expense">صرف اخراجات</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="records-category-filter">زمرہ</label>
            <select
              id="records-category-filter"
              className="form-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="all">تمام زمرہ جات</option>
              {visibleCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="records-start-date">تاریخ سے</label>
            <input
              id="records-start-date"
              type="date"
              className="form-input form-input-num"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="records-end-date">تاریخ تک</label>
            <input
              id="records-end-date"
              type="date"
              className="form-input form-input-num"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>

          <button
            id="records-reset-filters-btn"
            type="button"
            className="btn btn-secondary"
            onClick={resetFilters}
            title="فلٹر صاف کریں"
          >
            <RotateCcw size={16} />
            <span>صاف</span>
          </button>
        </div>

        {/* Summary Strip */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 14,
          }}
        >
          <span className="status-tag status-neutral">کل تعداد: {filteredLedger.length}</span>
          <span className="status-tag status-surplus">
            منتخب آمدن: <span className="num" dir="ltr">{formatPKR(filteredTotals.income)}</span>
          </span>
          <span className="status-tag status-deficit">
            منتخب اخراجات: <span className="num" dir="ltr">{formatPKR(filteredTotals.expense)}</span>
          </span>
          <span className={`status-tag ${filteredTotals.net < 0 ? 'status-deficit' : 'status-gold'}`}>
            خالص فرق: <span className="num" dir="ltr">{formatPKR(filteredTotals.net)}</span>
          </span>
          <span className="status-tag status-neutral">
            ابتدائی بقایا: <span className="num" dir="ltr">{formatPKR(openingBalance.amount)}</span>
          </span>
        </div>

        {filteredLedger.length === 0 ? (
          <div className="empty-state">آپ کے فلٹر کے مطابق کوئی ریکارڈ نہیں ملا۔</div>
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
                  <th>چلتا ہوا بقایا</th>
                  <th>عمل</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.map((tx) => (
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
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onNavigate(tx.type === 'income' ? 'income' : 'expenses')}
                          title="آمدن/اخراجات صفحہ پر جائیں"
                        >
                          دیکھیں
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          title="حذف کریں"
                          aria-label="حذف کریں"
                          onClick={() => (isAdmin ? onDeleteRequest(tx) : onRequestLogin())}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Custom Categories Manager */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">کسٹم زمرہ جات کا انتظام</h2>
          {!isAdmin && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRequestLogin}>
              <Lock size={14} />
              <span>تبدیلی کے لیے لاگ ان کریں</span>
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <select
            id="manage-cat-type"
            className="form-select"
            style={{ width: 170 }}
            value={newCatType}
            onChange={(e) => setNewCatType(e.target.value as TransactionType)}
            disabled={!isAdmin}
          >
            <option value="income">آمدن کا زمرہ</option>
            <option value="expense">اخراجات کا زمرہ</option>
          </select>
          <input
            id="manage-cat-name"
            type="text"
            className="form-input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="نیا کسٹم زمرہ لکھیں (مثلاً: زکوٰۃ فنڈ یا کتابیں)..."
            value={newCatName}
            onChange={(e) => setNewCatName(e.target.value)}
            disabled={!isAdmin}
          />
          <button
            id="manage-cat-add-btn"
            type="button"
            className="btn btn-primary"
            onClick={handleAddCat}
          >
            <Plus size={16} />
            <span>شامل کریں</span>
          </button>
        </div>

        {catMessage && (
          <div className={catMessage.kind === 'ok' ? 'form-success' : 'form-error'}>
            <span>{catMessage.text}</span>
          </div>
        )}

        <div className="grid-equal-2" style={{ marginTop: 18, marginBottom: 0 }}>
          <div>
            <h3 style={{ fontSize: '0.95rem', color: 'var(--emerald-900)' }}>
              آمدن کے زمرہ جات ({incomeCats.length})
            </h3>
            <div className="chip-list">
              {incomeCats.map((cat) => (
                <span key={cat.id} className="cat-chip">
                  <span>{cat.name}</span>
                  {!cat.isDefault && isAdmin && (
                    <button
                      type="button"
                      className="cat-chip-del"
                      title="زمرہ حذف کریں"
                      onClick={() => handleDeleteCat(cat.id)}
                    >
                      <X size={14} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 style={{ fontSize: '0.95rem', color: 'var(--deficit)' }}>
              اخراجات کے زمرہ جات ({expenseCats.length})
            </h3>
            <div className="chip-list">
              {expenseCats.map((cat) => (
                <span key={cat.id} className="cat-chip cat-chip-expense">
                  <span>{cat.name}</span>
                  {!cat.isDefault && isAdmin && (
                    <button
                      type="button"
                      className="cat-chip-del"
                      title="زمرہ حذف کریں"
                      onClick={() => handleDeleteCat(cat.id)}
                    >
                      <X size={14} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
