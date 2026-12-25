import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Download,
  FileText,
  History,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  WifiOff,
  AlertCircle,
} from 'lucide-react';
import { ConfirmModal } from './components/ConfirmModal';
import { DashboardView } from './components/DashboardView';
import { PinModal } from './components/PinModal';
import { RecordsView } from './components/RecordsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { TransactionModule } from './components/TransactionModule';
import { DEFAULT_MOSQUE_PROFILE, getMonthKey, LOGO_URL } from './constants/defaults';
import {
  addCategoryRecord,
  addTransactionRecord,
  clearAllTransactionsAndResetBalance,
  deleteCategoryRecord,
  deleteTransactionRecord,
  exportDatabaseSnapshot,
  initializeAndLoadDatabase,
  loadFreshSampleTransactions,
  restoreDatabaseSnapshot,
  saveMosqueProfileSetting,
  saveOpeningBalanceSetting,
  saveSecuritySetting,
  updateTransactionRecord,
  type HydratedState,
} from './db/indexedDb';
import type {
  ActivePage,
  AppDatabaseSnapshot,
  MosqueProfile,
  OpeningBalanceSetting,
  SecuritySetting,
  Transaction,
  TransactionInput,
  TransactionType,
} from './types/accounting';
import {
  buildMonthlyTrend,
  calculateCategoryBreakdown,
  calculateDashboardMetrics,
  getMonthBounds,
  sortTransactionsNewestFirst,
} from './utils/accounting';
import { formatPKR } from './utils/format';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const SESSION_ADMIN_KEY = 'masjid-madina-admin-unlocked';

const NAV_ITEMS: Array<{ id: ActivePage; label: string; short: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'ڈیش بورڈ', short: 'ڈیش بورڈ', icon: LayoutDashboard },
  { id: 'income', label: 'آمدن (چندہ)', short: 'آمدن', icon: ArrowUpCircle },
  { id: 'expenses', label: 'اخراجات', short: 'اخراجات', icon: ArrowDownCircle },
  { id: 'records', label: 'مکمل ریکارڈ', short: 'ریکارڈ', icon: History },
  { id: 'reports', label: 'رپورٹس / PDF', short: 'رپورٹس', icon: FileText },
  { id: 'settings', label: 'ترتیبات اور بیک اپ', short: 'ترتیبات', icon: Settings },
];

export default function App() {
  const [state, setState] = useState<HydratedState | null>(null);
  const [loadError, setLoadError] = useState('');
  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(getMonthKey());

  const [isAdmin, setIsAdmin] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(SESSION_ADMIN_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const notify = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const reloadDatabase = useCallback(async () => {
    try {
      const hydrated = await initializeAndLoadDatabase();
      setState(hydrated);
      setLoadError('');
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'مقامی ڈیٹا بیس لوڈ کرنے میں مسئلہ پیش آیا۔'
      );
    }
  }, []);

  useEffect(() => {
    reloadDatabase();
  }, [reloadDatabase]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
    };
  }, []);

  const handleAdminUnlock = () => {
    setIsAdmin(true);
    setPinModalOpen(false);
    try {
      sessionStorage.setItem(SESSION_ADMIN_KEY, 'true');
    } catch {
      // Ignore storage error
    }
    notify('ایڈمن موڈ کامیابی سے فعال ہو گیا۔');
  };

  const handleAdminLock = () => {
    setIsAdmin(false);
    try {
      sessionStorage.removeItem(SESSION_ADMIN_KEY);
    } catch {
      // Ignore storage error
    }
    notify('اکاؤنٹ لاک کر دیا گیا (صرف مشاہدہ موڈ)۔');
  };

  const handleInstallPwa = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      notify('ایپ کامیابی سے انسٹال ہو گئی۔');
    }
    setInstallPrompt(null);
  };

  const handleAddTransaction = async (input: TransactionInput) => {
    const created = await addTransactionRecord(input);
    setState((prev) =>
      prev ? { ...prev, transactions: [...prev.transactions, created] } : prev
    );
    notify(input.type === 'income' ? 'آمدن کا اندراج محفوظ ہو گیا۔' : 'خرچ کا اندراج محفوظ ہو گیا۔');
  };

  const handleUpdateTransaction = async (id: string, input: TransactionInput) => {
    const updated = await updateTransactionRecord(id, input);
    setState((prev) =>
      prev
        ? {
            ...prev,
            transactions: prev.transactions.map((tx) => (tx.id === id ? updated : tx)),
          }
        : prev
    );
    notify('ریکارڈ کامیابی سے اپ ڈیٹ ہو گیا۔');
  };

  const handleConfirmDeleteTx = async () => {
    if (!pendingDeleteTx) return;
    try {
      await deleteTransactionRecord(pendingDeleteTx.id);
      setState((prev) =>
        prev
          ? {
              ...prev,
              transactions: prev.transactions.filter((tx) => tx.id !== pendingDeleteTx.id),
            }
          : prev
      );
      notify('ریکارڈ کامیابی سے حذف کر دیا گیا۔');
    } catch {
      notify('ریکارڈ حذف کرنے میں مسئلہ پیش آیا۔', true);
    } finally {
      setPendingDeleteTx(null);
    }
  };

  const handleAddCategory = async (type: TransactionType, name: string) => {
    const created = await addCategoryRecord(type, name);
    setState((prev) =>
      prev ? { ...prev, categories: [...prev.categories, created] } : prev
    );
    return created;
  };

  const handleDeleteCategory = async (id: string) => {
    await deleteCategoryRecord(id);
    setState((prev) =>
      prev ? { ...prev, categories: prev.categories.filter((c) => c.id !== id) } : prev
    );
  };

  const handleSaveOpeningBalance = async (setting: OpeningBalanceSetting) => {
    const saved = await saveOpeningBalanceSetting(setting);
    setState((prev) => (prev ? { ...prev, openingBalance: saved } : prev));
  };

  const handleSaveMosqueProfile = async (profile: MosqueProfile) => {
    const saved = await saveMosqueProfileSetting(profile);
    setState((prev) => (prev ? { ...prev, mosqueProfile: saved } : prev));
  };

  const handleSaveSecurity = async (setting: SecuritySetting) => {
    const saved = await saveSecuritySetting(setting);
    setState((prev) => (prev ? { ...prev, security: saved } : prev));
  };

  const handleExportBackup = async (): Promise<AppDatabaseSnapshot> => {
    const snap = await exportDatabaseSnapshot();
    setState((prev) =>
      prev ? { ...prev, meta: { ...prev.meta, lastBackupAt: snap.exportedAt } } : prev
    );
    return snap;
  };

  const handleRestoreBackup = async (
    snapshot: AppDatabaseSnapshot,
    mode: 'replace' | 'merge'
  ) => {
    const hydrated = await restoreDatabaseSnapshot(snapshot, mode);
    setState(hydrated);
  };

  const handleConfirmClearAll = async () => {
    await clearAllTransactionsAndResetBalance();
    await reloadDatabase();
    setConfirmClearAll(false);
    notify('تمام ٹرانزیکشنز صاف کر دی گئیں۔ اب آپ نیا حساب شروع کر سکتے ہیں۔');
  };

  const handleLoadSampleData = async () => {
    await loadFreshSampleTransactions();
    await reloadDatabase();
    notify('نمونہ ریکارڈ کامیابی سے لوڈ ہو گیا۔');
  };

  const dashboardMetrics = useMemo(() => {
    if (!state) return null;
    return calculateDashboardMetrics(state.transactions, state.openingBalance, selectedMonth);
  }, [state, selectedMonth]);

  const monthlyTrend = useMemo(() => {
    if (!state) return [];
    return buildMonthlyTrend(state.transactions, state.openingBalance, selectedMonth, 6);
  }, [state, selectedMonth]);

  const selectedMonthIncomeBreakdown = useMemo(() => {
    if (!state) return [];
    const { startDate, endDate } = getMonthBounds(selectedMonth);
    const inMonth = state.transactions.filter((tx) => tx.date >= startDate && tx.date <= endDate);
    return calculateCategoryBreakdown(inMonth, 'income');
  }, [state, selectedMonth]);

  const recentTransactions = useMemo(() => {
    if (!state) return [];
    return sortTransactionsNewestFirst(state.transactions).slice(0, 8);
  }, [state]);

  if (loadError) {
    return (
      <div className="splash-screen">
        <img src={LOGO_URL} alt={DEFAULT_MOSQUE_PROFILE.name} className="splash-logo" />
        <h1 className="splash-title">{DEFAULT_MOSQUE_PROFILE.name}</h1>
        <p className="splash-sub">{loadError}</p>
        <button type="button" className="btn btn-gold" onClick={reloadDatabase}>
          دوبارہ کوشش کریں
        </button>
      </div>
    );
  }

  if (!state || !dashboardMetrics) {
    return (
      <div className="splash-screen">
        <img src={LOGO_URL} alt={DEFAULT_MOSQUE_PROFILE.name} className="splash-logo" />
        <h1 className="splash-title">{DEFAULT_MOSQUE_PROFILE.name}</h1>
        <p className="splash-sub">آف لائن ڈیٹا بیس لوڈ ہو رہا ہے...</p>
      </div>
    );
  }

  const mosque = state.mosqueProfile;

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar no-print" aria-label="مین نیویگیشن">
        <div className="sidebar-brand">
          <img src={LOGO_URL} alt={mosque.name} className="sidebar-logo" />
          <div className="sidebar-brand-text">
            <div className="mosque-name">{mosque.name}</div>
            <div className="mosque-addr">{mosque.address}</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                id={`nav-${item.id}`}
                type="button"
                className={`nav-item ${activePage === item.id ? 'active' : ''}`}
                onClick={() => setActivePage(item.id)}
              >
                <Icon size={20} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className={`auth-pill ${isAdmin ? 'auth-pill-admin' : ''}`}>
            <span className="auth-status-text">
              {isAdmin ? <ShieldCheck size={15} /> : <Lock size={15} />}
              <span>{isAdmin ? 'ایڈمن فعال' : 'صرف مشاہدہ'}</span>
            </span>
            <span style={{ fontSize: '0.7rem', opacity: 0.85 }}>
              {isOnline ? 'آن لائن / آف لائن' : 'آف لائن'}
            </span>
          </div>

          {isAdmin ? (
            <button
              id="sidebar-logout-btn"
              type="button"
              className="sidebar-action-btn"
              onClick={handleAdminLock}
            >
              <LogOut size={15} />
              <span>لاگ آؤٹ / لاک کریں</span>
            </button>
          ) : (
            <button
              id="sidebar-login-btn"
              type="button"
              className="sidebar-action-btn"
              onClick={() => setPinModalOpen(true)}
            >
              <Lock size={15} />
              <span>ایڈمن لاگ ان (PIN)</span>
            </button>
          )}

          {installPrompt && (
            <button type="button" className="sidebar-install-btn" onClick={handleInstallPwa}>
              <Download size={15} />
              <span>ایپ انسٹال کریں</span>
            </button>
          )}

          <div className="sidebar-meta dir-ltr">{mosque.appName}</div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="mobile-topbar no-print">
        <div className="mobile-brand">
          <img src={LOGO_URL} alt={mosque.name} />
          <div>
            <div className="mobile-brand-name">{mosque.name}</div>
            <div className="mobile-brand-addr">{mosque.address}</div>
          </div>
        </div>
        <div className="mobile-top-actions">
          {installPrompt && (
            <button type="button" className="mobile-chip-btn" onClick={handleInstallPwa}>
              <Download size={13} />
              <span>انسٹال</span>
            </button>
          )}
          <button
            type="button"
            className="mobile-chip-btn"
            onClick={isAdmin ? handleAdminLock : () => setPinModalOpen(true)}
          >
            {isAdmin ? <ShieldCheck size={14} /> : <Lock size={14} />}
            <span>{isAdmin ? 'لاک' : 'لاگ ان'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {!isOnline && (
          <div className="notice-banner notice-offline no-print">
            <span className="notice-banner-content">
              <WifiOff size={16} />
              <span>انٹرنیٹ منقطع ہے — ایپ آف لائن موڈ میں محفوظ طریقے سے کام کر رہی ہے۔</span>
            </span>
          </div>
        )}

        {state.meta.usingSampleData && activePage === 'dashboard' && (
          <div className="notice-banner no-print">
            <span className="notice-banner-content">
              <Info size={16} />
              <span>
                یہ ابتدائی نمونہ ریکارڈ (Sample Data) ہے تاکہ آپ تمام حسابات و رپورٹس دیکھ سکیں۔ حقیقی حساب
                شروع کرنے کے لیے ترتیبات سے ڈیٹا صاف کر سکتے ہیں۔
              </span>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActivePage('settings')}
            >
              ترتیبات کھولیں
            </button>
          </div>
        )}

        {activePage === 'dashboard' && (
          <DashboardView
            mosque={mosque}
            metrics={dashboardMetrics}
            monthlyTrend={monthlyTrend}
            incomeBreakdown={selectedMonthIncomeBreakdown}
            recentTransactions={recentTransactions}
            selectedMonth={selectedMonth}
            onChangeMonth={setSelectedMonth}
            onNavigate={setActivePage}
            isAdmin={isAdmin}
            onRequestLogin={() => setPinModalOpen(true)}
          />
        )}

        {activePage === 'income' && (
          <TransactionModule
            type="income"
            transactions={state.transactions}
            categories={state.categories}
            isAdmin={isAdmin}
            onRequestLogin={() => setPinModalOpen(true)}
            onAdd={handleAddTransaction}
            onUpdate={handleUpdateTransaction}
            onDeleteRequest={(tx) => setPendingDeleteTx(tx)}
            onAddCategory={handleAddCategory}
          />
        )}

        {activePage === 'expenses' && (
          <TransactionModule
            type="expense"
            transactions={state.transactions}
            categories={state.categories}
            isAdmin={isAdmin}
            onRequestLogin={() => setPinModalOpen(true)}
            onAdd={handleAddTransaction}
            onUpdate={handleUpdateTransaction}
            onDeleteRequest={(tx) => setPendingDeleteTx(tx)}
            onAddCategory={handleAddCategory}
          />
        )}

        {activePage === 'records' && (
          <RecordsView
            mosque={mosque}
            transactions={state.transactions}
            categories={state.categories}
            openingBalance={state.openingBalance}
            isAdmin={isAdmin}
            onRequestLogin={() => setPinModalOpen(true)}
            onDeleteRequest={(tx) => setPendingDeleteTx(tx)}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
            onNavigate={setActivePage}
          />
        )}

        {activePage === 'reports' && (
          <ReportsView
            mosque={mosque}
            transactions={state.transactions}
            openingBalance={state.openingBalance}
            onNotify={notify}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView
            mosque={mosque}
            openingBalance={state.openingBalance}
            security={state.security}
            meta={state.meta}
            transactionCount={state.transactions.length}
            categoryCount={state.categories.length}
            isAdmin={isAdmin}
            onRequestLogin={() => setPinModalOpen(true)}
            onSaveOpeningBalance={handleSaveOpeningBalance}
            onSaveMosqueProfile={handleSaveMosqueProfile}
            onSaveSecurity={handleSaveSecurity}
            onExportBackup={handleExportBackup}
            onRestoreBackup={handleRestoreBackup}
            onRequestClearData={() => setConfirmClearAll(true)}
            onLoadSampleData={handleLoadSampleData}
            canInstallPwa={Boolean(installPrompt)}
            onInstallPwa={handleInstallPwa}
            onNotify={notify}
          />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav no-print" aria-label="موبائل نیویگیشن">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`mobile-nav-btn ${activePage === item.id ? 'active' : ''}`}
              onClick={() => setActivePage(item.id)}
            >
              <Icon size={20} />
              <span>{item.short}</span>
            </button>
          );
        })}
      </nav>

      {/* Admin PIN Modal */}
      <PinModal
        open={pinModalOpen}
        mosque={mosque}
        security={state.security}
        onSuccess={handleAdminUnlock}
        onClose={() => setPinModalOpen(false)}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingDeleteTx)}
        title="ریکارڈ حذف کرنے کی تصدیق"
        message={
          pendingDeleteTx
            ? `کیا آپ واقعی "${pendingDeleteTx.name || pendingDeleteTx.category}" کی رقم ${formatPKR(
                pendingDeleteTx.amount
              )} (${pendingDeleteTx.category}) حذف کرنا چاہتے ہیں؟ یہ عمل واپس نہیں ہو سکے گا۔`
            : ''
        }
        onConfirm={handleConfirmDeleteTx}
        onCancel={() => setPendingDeleteTx(null)}
      />

      {/* Clear All Data Confirmation Modal */}
      <ConfirmModal
        open={confirmClearAll}
        title="تمام ٹرانزیکشنز صاف کریں؟"
        message="اس سے تمام درج شدہ آمدن و اخراجات حذف ہو جائیں گے اور ابتدائی بقایا صفر ہو جائے گا۔ براہ کرم پہلے JSON بیک اپ محفوظ کر لیں۔"
        confirmLabel="جی ہاں، سب صاف کریں"
        onConfirm={handleConfirmClearAll}
        onCancel={() => setConfirmClearAll(false)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`toast ${toast.isError ? 'toast-error' : ''}`}
          role={toast.isError ? 'alert' : 'status'}
        >
          {toast.isError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
