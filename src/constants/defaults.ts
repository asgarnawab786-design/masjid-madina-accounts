import type {
  CategoryItem,
  MosqueProfile,
  OpeningBalanceSetting,
  TransactionInput,
} from '../types/accounting';

export const DEFAULT_ADMIN_PIN = '1234';

export const LOGO_URL = `${import.meta.env.BASE_URL}logo.png`;

export const DEFAULT_MOSQUE_PROFILE: MosqueProfile = {
  name: 'جامع مسجد مدینہ',
  address: 'چک نمبر 3/4 ایل، اوکاڑہ',
  appName: 'Masjid Madina Accounts',
  phone: '',
  registrationNote: 'مسجد کمیٹی کے زیرِ انتظام',
};

export const DEFAULT_INCOME_CATEGORIES: string[] = [
  'جمعہ کا چندہ',
  'عام چندہ',
  'رمضان المبارک',
  'مسجد تعمیراتی فنڈ',
  'سولر فنڈ',
  'بجلی فنڈ',
  'دیگر عطیات',
];

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'امام صاحب کی تنخواہ',
  'مؤذن صاحب کی تنخواہ',
  'بجلی کا بل',
  'گیس کا بل',
  'صفائی',
  'تعمیراتی کام',
  'مرمت',
  'دیگر اخراجات',
];

export const URDU_MONTHS: string[] = [
  'جنوری',
  'فروری',
  'مارچ',
  'اپریل',
  'مئی',
  'جون',
  'جولائی',
  'اگست',
  'ستمبر',
  'اکتوبر',
  'نومبر',
  'دسمبر',
];

export function buildDefaultCategories(): CategoryItem[] {
  const now = new Date().toISOString();
  const income = DEFAULT_INCOME_CATEGORIES.map((name, idx) => ({
    id: `cat-inc-default-${idx + 1}`,
    type: 'income' as const,
    name,
    isDefault: true,
    createdAt: now,
  }));
  const expense = DEFAULT_EXPENSE_CATEGORIES.map((name, idx) => ({
    id: `cat-exp-default-${idx + 1}`,
    type: 'expense' as const,
    name,
    isDefault: true,
    createdAt: now,
  }));
  return [...income, ...expense];
}

export function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + deltaMonths, 1);
  return getMonthKey(d);
}

export function getDefaultOpeningBalance(): OpeningBalanceSetting {
  const twoMonthsAgo = shiftMonthKey(getMonthKey(), -2);
  return {
    amount: 145000,
    date: `${twoMonthsAgo}-01`,
    note: 'سابقہ کیش بک سے منتقل شدہ ابتدائی رقم',
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Generates realistic Urdu sample transactions across the previous 2 months
 * and the current month so the dashboard, charts, carry-forward logic, and
 * reports work out-of-the-box on first launch. Users can wipe sample data
 * in one click from Settings.
 */
export function buildSampleTransactionInputs(): TransactionInput[] {
  const m0 = getMonthKey(); // current month
  const m1 = shiftMonthKey(m0, -1); // last month
  const m2 = shiftMonthKey(m0, -2); // two months ago

  const todayDay = Math.min(new Date().getDate(), 24);
  const padDay = (d: number) => String(Math.max(1, Math.min(28, d))).padStart(2, '0');

  return [
    // Two months ago
    {
      type: 'income',
      date: `${m2}-02`,
      name: 'نمازی حضرات',
      category: 'جمعہ کا چندہ',
      amount: 32500,
      description: 'پہلے جمعہ کی نماز کا مجموعی چندہ',
      receiptNo: 'INC-1001',
    },
    {
      type: 'income',
      date: `${m2}-09`,
      name: 'حاجی محمد اسلم',
      category: 'سولر فنڈ',
      amount: 50000,
      description: 'سولر پینل کی تنصیب کے لیے عطیہ',
      receiptNo: 'INC-1002',
    },
    {
      type: 'income',
      date: `${m2}-16`,
      name: 'چوہدری طارق محمود',
      category: 'مسجد تعمیراتی فنڈ',
      amount: 40000,
      description: 'وضو خانہ ٹائلوں کے لیے تعاون',
      receiptNo: 'INC-1003',
    },
    {
      type: 'expense',
      date: `${m2}-05`,
      name: 'مولانا حافظ عبداللہ',
      category: 'امام صاحب کی تنخواہ',
      amount: 35000,
      description: 'ماہانہ مشاہرہ برائے امامت',
    },
    {
      type: 'expense',
      date: `${m2}-05`,
      name: 'قاری بلال احمد',
      category: 'مؤذن صاحب کی تنخواہ',
      amount: 20000,
      description: 'ماہانہ تنخواہ برائے مؤذن صاحب',
    },
    {
      type: 'expense',
      date: `${m2}-14`,
      name: 'لیسکو (LESCO)',
      category: 'بجلی کا بل',
      amount: 18400,
      description: 'مسجد میٹر کا ماہانہ بجلی بل',
    },
    {
      type: 'expense',
      date: `${m2}-20`,
      name: 'صفائی کا سامان',
      category: 'صفائی',
      amount: 4800,
      description: 'فینائل، جھاڑو، صابن اور خوشبو',
    },

    // Previous month
    {
      type: 'income',
      date: `${m1}-06`,
      name: 'نمازی حضرات',
      category: 'جمعہ کا چندہ',
      amount: 36800,
      description: 'جمعہ کا چندہ — ہفتہ وار',
      receiptNo: 'INC-1004',
    },
    {
      type: 'income',
      date: `${m1}-12`,
      name: 'ملک سجاد حسین',
      category: 'بجلی فنڈ',
      amount: 22000,
      description: 'بجلی بل کے تعاون کی مد میں',
      receiptNo: 'INC-1005',
    },
    {
      type: 'income',
      date: `${m1}-18`,
      name: 'میاں عمران احمد',
      category: 'عام چندہ',
      amount: 25000,
      description: 'ماہانہ مستقل عطیہ',
      receiptNo: 'INC-1006',
    },
    {
      type: 'income',
      date: `${m1}-22`,
      name: 'اہلِ محلہ',
      category: 'سولر فنڈ',
      amount: 45000,
      description: 'سولر بیٹری کے لیے اجتماعی چندہ',
      receiptNo: 'INC-1007',
    },
    {
      type: 'expense',
      date: `${m1}-03`,
      name: 'مولانا حافظ عبداللہ',
      category: 'امام صاحب کی تنخواہ',
      amount: 35000,
      description: 'ماہانہ مشاہرہ برائے امامت',
    },
    {
      type: 'expense',
      date: `${m1}-03`,
      name: 'قاری بلال احمد',
      category: 'مؤذن صاحب کی تنخواہ',
      amount: 20000,
      description: 'ماہانہ تنخواہ برائے مؤذن صاحب',
    },
    {
      type: 'expense',
      date: `${m1}-15`,
      name: 'لیسکو (LESCO)',
      category: 'بجلی کا بل',
      amount: 16200,
      description: 'ماہانہ بجلی بل ادائیگی',
    },
    {
      type: 'expense',
      date: `${m1}-17`,
      name: 'سوئی ناردرن گیس',
      category: 'گیس کا بل',
      amount: 3900,
      description: 'گرم پانی و گیس کا ماہانہ بل',
    },
    {
      type: 'expense',
      date: `${m1}-24`,
      name: 'حافظ انور الیکٹریشن',
      category: 'مرمت',
      amount: 12500,
      description: 'ساؤنڈ سسٹم اور مائیک کی مرمت',
    },

    // Current month
    {
      type: 'income',
      date: `${m0}-${padDay(Math.min(todayDay, 4))}`,
      name: 'نمازی حضرات',
      category: 'جمعہ کا چندہ',
      amount: 39200,
      description: 'پہلے جمعہ کا چندہ',
      receiptNo: 'INC-1008',
    },
    {
      type: 'income',
      date: `${m0}-${padDay(Math.min(todayDay, 10))}`,
      name: 'حاجی رشید احمد',
      category: 'مسجد تعمیراتی فنڈ',
      amount: 60000,
      description: 'برآمدے کے ماربل کے لیے عطیہ',
      receiptNo: 'INC-1009',
    },
    {
      type: 'income',
      date: `${m0}-${padDay(Math.min(todayDay, 14))}`,
      name: 'محمد زبیر اور برادران',
      category: 'رمضان المبارک',
      amount: 30000,
      description: 'رمضان افطار و انتظامات پیشگی فنڈ',
      receiptNo: 'INC-1010',
    },
    {
      type: 'income',
      date: `${m0}-${padDay(todayDay)}`,
      name: 'نمازی حضرات',
      category: 'عام چندہ',
      amount: 18500,
      description: 'مسجد کے چندہ بکس سے حاصل رقم',
      receiptNo: 'INC-1011',
    },
    {
      type: 'expense',
      date: `${m0}-${padDay(Math.min(todayDay, 2))}`,
      name: 'مولانا حافظ عبداللہ',
      category: 'امام صاحب کی تنخواہ',
      amount: 35000,
      description: 'ماہانہ مشاہرہ امام صاحب',
    },
    {
      type: 'expense',
      date: `${m0}-${padDay(Math.min(todayDay, 2))}`,
      name: 'قاری بلال احمد',
      category: 'مؤذن صاحب کی تنخواہ',
      amount: 20000,
      description: 'ماہانہ تنخواہ مؤذن صاحب',
    },
    {
      type: 'expense',
      date: `${m0}-${padDay(Math.min(todayDay, 12))}`,
      name: 'لیسکو (LESCO)',
      category: 'بجلی کا بل',
      amount: 15800,
      description: 'ماہانہ بجلی بل ادائیگی',
    },
    {
      type: 'expense',
      date: `${m0}-${padDay(Math.min(todayDay, 18))}`,
      name: 'ماسٹر ندیم ٹھیکیدار',
      category: 'تعمیراتی کام',
      amount: 28000,
      description: 'برآمدے کی مرمت و سیمنٹ کا کام',
    },
    {
      type: 'expense',
      date: `${m0}-${padDay(Math.min(todayDay, 20))}`,
      name: 'مسجد صفائی',
      category: 'صفائی',
      amount: 4200,
      description: 'قالین کی صفائی اور خوشبو کا سامان',
    },
  ];
}
