export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  type: TransactionType;
  date: string; // YYYY-MM-DD
  name: string; // Donor name for income, Payee/Reference for expense
  category: string;
  amount: number; // Positive PKR integer or decimal rounded to 2 places
  description: string;
  receiptNo?: string;
  fingerprint: string;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionInput {
  type: TransactionType;
  date: string;
  name: string;
  category: string;
  amount: number;
  description: string;
  receiptNo?: string;
}

export interface LedgerEntry extends Transaction {
  runningBalance: number;
}

export interface CategoryItem {
  id: string;
  type: TransactionType;
  name: string;
  isDefault: boolean;
  createdAt: string;
}

export interface MosqueProfile {
  name: string;
  address: string;
  appName: string;
  phone?: string;
  registrationNote?: string;
}

export interface OpeningBalanceSetting {
  amount: number;
  date: string; // YYYY-MM-DD effective date
  note: string;
  updatedAt: string;
}

export interface SecuritySetting {
  pinHash: string;
  salt: string;
  isDefaultPin: boolean;
  updatedAt: string;
}

export interface AppMetaSetting {
  initialized: boolean;
  usingSampleData: boolean;
  lastBackupAt?: string;
}

export interface AppDatabaseSnapshot {
  app: 'Masjid Madina Accounts';
  schemaVersion: 1;
  exportedAt: string;
  mosqueProfile: MosqueProfile;
  openingBalance: OpeningBalanceSetting;
  categories: CategoryItem[];
  transactions: Transaction[];
  security?: SecuritySetting;
}

export interface PeriodSummary {
  startDate: string;
  endDate: string;
  previousBalance: number;
  midPeriodOpeningAdjustment: number;
  totalIncome: number;
  totalExpenses: number;
  netChange: number;
  closingBalance: number;
  status: 'surplus' | 'deficit' | 'balanced';
  transactionCount: number;
  incomeCount: number;
  expenseCount: number;
}

export interface DashboardMetrics {
  totalIncomeAllTime: number;
  totalExpensesAllTime: number;
  openingBalanceAmount: number;
  currentBalance: number;
  selectedMonth: string; // YYYY-MM
  previousMonthBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  monthlyClosingBalance: number;
  monthlyNetChange: number;
  balanceStatus: 'surplus' | 'deficit' | 'balanced';
  monthlyStatus: 'surplus' | 'deficit' | 'balanced';
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface MonthlySeriesPoint {
  monthKey: string; // YYYY-MM
  label: string; // Urdu short month
  income: number;
  expense: number;
  net: number;
  closingBalance: number;
}

export type ActivePage =
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'records'
  | 'reports'
  | 'settings';

export type ReportType = 'daily' | 'monthly' | 'yearly' | 'custom';
