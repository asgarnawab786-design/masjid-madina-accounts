import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { getTodayISO } from '../constants/defaults';
import type {
  CategoryItem,
  Transaction,
  TransactionInput,
  TransactionType,
} from '../types/accounting';
import {
  filterTransactions,
  roundMoney,
  sortTransactionsNewestFirst,
} from '../utils/accounting';
import { formatDisplayDate, formatPKR } from '../utils/format';

interface TransactionModuleProps {
  type: TransactionType;
  transactions: Transaction[];
  categories: CategoryItem[];
  isAdmin: boolean;
  onRequestLogin: () => void;
  onAdd: (input: TransactionInput) => Promise<void>;
  onUpdate: (id: string, input: TransactionInput) => Promise<void>;
  onDeleteRequest: (tx: Transaction) => void;
  onAddCategory: (type: TransactionType, name: string) => Promise<CategoryItem>;
}

export function TransactionModule({
  type,
  transactions,
  categories,
  isAdmin,
  onRequestLogin,
  onAdd,
  onUpdate,
  onDeleteRequest,
  onAddCategory,
}: TransactionModuleProps) {
  const isIncome = type === 'income';
  const typeCategories = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  const [date, setDate] = useState(getTodayISO());
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState(typeCategories[0]?.name ?? '');
  const [receiptNo, setReceiptNo] = useState('');
  const [description, setDescription] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  const resolvedCategory = useMemo(() => {
    if (typeCategories.some((c) => c.name === category)) return category;
    return typeCategories[0]?.name ?? '';
  }, [typeCategories, category]);

  const moduleRows = useMemo(() => {
    const filtered = filterTransactions(transactions, {
      type,
      search,
      category: catFilter,
    });
    return sortTransactionsNewestFirst(filtered);
  }, [transactions, type, search, catFilter]);

  const moduleTotal = useMemo(
    () => roundMoney(moduleRows.reduce((acc, tx) => acc + tx.amount, 0)),
    [moduleRows]
  );

  const resetForm = () => {
    setEditingId(null);
    setDate(getTodayISO());
    setName('');
    setAmount('');
    setReceiptNo('');
    setDescription('');
    setCategory(typeCategories[0]?.name ?? '');
    setError('');
  };

  const handleEdit = (tx: Transaction) => {
    if (!isAdmin) {
      onRequestLogin();
      return;
    }
    setEditingId(tx.id);
    setDate(tx.date);
    setName(tx.name);
    setAmount(String(tx.amount));
    setCategory(tx.category);
    setReceiptNo(tx.receiptNo ?? '');
    setDescription(tx.description);
    setError('');
    setSuccess('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      onRequestLogin();
      return;
    }
    setError('');
    setSuccess('');

    const parsedAmount = Number(amount);
    if (!date) {
      setError('براہ کرم تاریخ منتخب کریں۔');
      return;
    }
    if (isIncome && !name.trim()) {
      setError('براہ کرم چندہ دینے والے کا نام درج کریں۔');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('براہ کرم صفر سے بڑی درست رقم درج کریں۔');
      return;
    }
    if (!resolvedCategory) {
      setError('براہ کرم زمرہ منتخب کریں۔');
      return;
    }

    const payload: TransactionInput = {
      type,
      date,
      name: name.trim() || (isIncome ? 'نامعلوم' : resolvedCategory),
      category: resolvedCategory,
      amount: roundMoney(parsedAmount),
      description: description.trim(),
      receiptNo: receiptNo.trim() || undefined,
    };

    setSaving(true);
    try {
      if (editingId) {
        await onUpdate(editingId, payload);
        setSuccess('ریکارڈ میں کامیابی سے ترمیم کر دی گئی۔');
      } else {
        await onAdd(payload);
        setSuccess(isIncome ? 'آمدن کا اندراج کامیابی سے محفوظ ہو گیا۔' : 'خرچ کا اندراج کامیابی سے محفوظ ہو گیا۔');
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ریکارڈ محفوظ کرنے میں خرابی پیش آئی۔');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCategory = async () => {
    if (!isAdmin) {
      onRequestLogin();
      return;
    }
    if (!newCatName.trim()) return;
    setError('');
    try {
      const created = await onAddCategory(type, newCatName);
      setCategory(created.name);
      setNewCatName('');
      setShowNewCat(false);
      setSuccess(`نیا زمرہ "${created.name}" شامل کر دیا گیا۔`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'زمرہ شامل نہیں ہو سکا۔');
    }
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">{isIncome ? 'آمدن کا انتظام' : 'اخراجات کا انتظام'}</h1>
          <p className="page-desc">
            {isIncome
              ? 'جمعہ کا چندہ، عطیات، تعمیراتی و سولر فنڈ کا محفوظ اور شفاف اندراج۔'
              : 'تنخواہوں، بجلی گیس بلوں، صفائی اور تعمیراتی اخراجات کا مکمل حساب۔'}
          </p>
        </div>
        <div
          className={`status-tag ${isIncome ? 'status-surplus' : 'status-deficit'}`}
          style={{ padding: '6px 14px', fontSize: '0.88rem' }}
        >
          <span>{isIncome ? 'مجموعی آمدن:' : 'مجموعی اخراجات:'}</span>
          <strong className="num" dir="ltr">
            {formatPKR(moduleTotal)}
          </strong>
        </div>
      </header>

      {!isAdmin && (
        <div className="readonly-bar">
          <span>
            <Lock size={15} style={{ verticalAlign: 'middle', marginLeft: 6 }} />
            آپ اس وقت صرف مشاہدے کے موڈ میں ہیں۔ نیا اندراج، ترمیم یا حذف کے لیے ایڈمن لاگ ان کریں۔
          </span>
          <button type="button" className="btn btn-primary btn-sm" onClick={onRequestLogin}>
            ایڈمن لاگ ان
          </button>
        </div>
      )}

      {/* Entry Form */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            {editingId
              ? isIncome
                ? 'آمدن کے ریکارڈ میں ترمیم'
                : 'خرچ کے ریکارڈ میں ترمیم'
              : isIncome
                ? 'نئی آمدن درج کریں'
                : 'نیا خرچ درج کریں'}
          </h2>
          {editingId && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetForm}>
              <X size={15} />
              <span>ترمیم منسوخ کریں</span>
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor={`${type}-date`}>
                <span>تاریخ *</span>
              </label>
              <input
                id={`${type}-date`}
                type="date"
                className="form-input form-input-num"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                disabled={!isAdmin}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor={`${type}-name`}>
                <span>{isIncome ? 'دینے والے کا نام *' : 'وصول کنندہ / حوالہ'}</span>
              </label>
              <input
                id={`${type}-name`}
                type="text"
                className="form-input"
                placeholder={isIncome ? 'مثلاً: حاجی محمد اسلم یا نمازی حضرات' : 'مثلاً: مولانا صاحب یا لیسکو'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required={isIncome}
                disabled={!isAdmin}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor={`${type}-category`}>
                <span>{isIncome ? 'آمدن کی قسم (زمرہ) *' : 'خرچ کی قسم (زمرہ) *'}</span>
                {isAdmin && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowNewCat((prev) => !prev)}
                  >
                    <Plus size={13} />
                    <span>نیا زمرہ</span>
                  </button>
                )}
              </label>
              <select
                id={`${type}-category`}
                className="form-select"
                value={resolvedCategory}
                onChange={(e) => setCategory(e.target.value)}
                disabled={!isAdmin}
              >
                {typeCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              {showNewCat && isAdmin && (
                <div className="inline-add-cat">
                  <input
                    id={`${type}-new-category-input`}
                    type="text"
                    className="form-input"
                    placeholder="نئے زمرے کا نام لکھیں..."
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                  />
                  <button
                    id={`${type}-add-category-btn`}
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleCreateCategory}
                  >
                    شامل کریں
                  </button>
                </div>
              )}
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor={`${type}-amount`}>
                <span>رقم (پاکستانی روپے) *</span>
              </label>
              <input
                id={`${type}-amount`}
                type="number"
                min="1"
                step="any"
                className="form-input form-input-num"
                placeholder="مثلاً: 15000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                disabled={!isAdmin}
              />
            </div>

            {isIncome && (
              <div className="form-field">
                <label className="form-label" htmlFor="income-receipt">
                  <span>رسید نمبر (اختیاری)</span>
                </label>
                <input
                  id="income-receipt"
                  type="text"
                  className="form-input form-input-num"
                  placeholder="INC-1012"
                  value={receiptNo}
                  onChange={(e) => setReceiptNo(e.target.value)}
                  disabled={!isAdmin}
                />
              </div>
            )}

            <div className={`form-field ${isIncome ? '' : 'form-field-full'}`}>
              <label className="form-label" htmlFor={`${type}-description`}>
                <span>تفصیل</span>
              </label>
              <textarea
                id={`${type}-description`}
                className="form-textarea"
                placeholder={isIncome ? 'چندہ یا عطیہ سے متعلق مختصر تفصیل...' : 'خرچ کی مکمل تفصیل...'}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
          </div>

          {error && (
            <div className="form-error" role="alert">
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 4 }} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="form-success" role="status">
              <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 4 }} />
              <span>{success}</span>
            </div>
          )}

          <div className="form-actions">
            <button
              id={`${type}-save-btn`}
              type="submit"
              className="btn btn-primary"
              disabled={saving}
            >
              <Save size={17} />
              <span>
                {saving
                  ? 'محفوظ ہو رہا ہے...'
                  : editingId
                    ? 'ترمیم محفوظ کریں'
                    : 'محفوظ کریں'}
              </span>
            </button>
            <button
              id={`${type}-clear-btn`}
              type="button"
              className="btn btn-secondary"
              onClick={resetForm}
              disabled={!isAdmin}
            >
              فارم صاف کریں
            </button>
          </div>
        </form>
      </section>

      {/* Records List */}
      <section className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            {isIncome ? 'درج شدہ آمدن کی فہرست' : 'درج شدہ اخراجات کی فہرست'} ({moduleRows.length})
          </h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div className="search-wrap" style={{ minWidth: 210 }}>
              <Search size={16} />
              <input
                id={`${type}-search-input`}
                type="text"
                className="form-input"
                placeholder="نام، تاریخ یا تفصیل تلاش کریں..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              id={`${type}-filter-category`}
              className="form-select"
              style={{ width: 'auto', minWidth: 170 }}
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
            >
              <option value="all">تمام زمرہ جات</option>
              {typeCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {moduleRows.length === 0 ? (
          <div className="empty-state">کوئی ریکارڈ دستیاب نہیں ہے۔</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>تاریخ</th>
                  {isIncome && <th>رسید نمبر</th>}
                  <th>{isIncome ? 'دینے والے کا نام' : 'وصول کنندہ / حوالہ'}</th>
                  <th>زمرہ</th>
                  <th>تفصیل</th>
                  <th>رقم</th>
                  <th>عمل</th>
                </tr>
              </thead>
              <tbody>
                {moduleRows.map((tx) => (
                  <tr key={tx.id}>
                    <td className="num" dir="ltr">
                      {formatDisplayDate(tx.date)}
                    </td>
                    {isIncome && (
                      <td className="num" dir="ltr">
                        {tx.receiptNo || '—'}
                      </td>
                    )}
                    <td>{tx.name || '—'}</td>
                    <td>{tx.category}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{tx.description || '—'}</td>
                    <td
                      className={`num ${isIncome ? 'text-surplus' : 'text-deficit'}`}
                      dir="ltr"
                    >
                      {formatPKR(tx.amount)}
                    </td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="ترمیم کریں"
                          aria-label="ترمیم کریں"
                          onClick={() => handleEdit(tx)}
                        >
                          <Pencil size={15} />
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
    </div>
  );
}
