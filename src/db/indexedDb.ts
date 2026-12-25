import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  buildDefaultCategories,
  buildSampleTransactionInputs,
  DEFAULT_ADMIN_PIN,
  DEFAULT_MOSQUE_PROFILE,
  getDefaultOpeningBalance,
} from '../constants/defaults';
import type {
  AppDatabaseSnapshot,
  AppMetaSetting,
  CategoryItem,
  MosqueProfile,
  OpeningBalanceSetting,
  SecuritySetting,
  Transaction,
  TransactionInput,
  TransactionType,
} from '../types/accounting';
import {
  computeTransactionFingerprint,
  findDuplicateTransaction,
  normalizeText,
  roundMoney,
} from '../utils/accounting';
import { generateId } from '../utils/format';
import { createSecuritySetting } from '../utils/security';

export const DB_NAME = 'masjid-madina-accounts-db';
export const DB_VERSION = 1;

interface MasjidDBSchema extends DBSchema {
  transactions: {
    key: string;
    value: Transaction;
    indexes: {
      'by-date': string;
      'by-type': TransactionType;
      'by-category': string;
      'by-fingerprint': string;
    };
  };
  categories: {
    key: string;
    value: CategoryItem;
    indexes: {
      'by-type': TransactionType;
    };
  };
  settings: {
    key: string;
    value: unknown;
  };
}

const KEYS = {
  mosqueProfile: 'mosqueProfile',
  openingBalance: 'openingBalance',
  security: 'security',
  meta: 'meta',
} as const;

let dbPromise: Promise<IDBPDatabase<MasjidDBSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<MasjidDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<MasjidDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('transactions')) {
          const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
          txStore.createIndex('by-date', 'date');
          txStore.createIndex('by-type', 'type');
          txStore.createIndex('by-category', 'category');
          txStore.createIndex('by-fingerprint', 'fingerprint');
        }
        if (!db.objectStoreNames.contains('categories')) {
          const catStore = db.createObjectStore('categories', { keyPath: 'id' });
          catStore.createIndex('by-type', 'type');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
      },
    });
  }
  return dbPromise;
}

export interface HydratedState {
  transactions: Transaction[];
  categories: CategoryItem[];
  mosqueProfile: MosqueProfile;
  openingBalance: OpeningBalanceSetting;
  security: SecuritySetting;
  meta: AppMetaSetting;
}

function buildTransactionFromInput(input: TransactionInput, existingId?: string, prevCreatedAt?: string): Transaction {
  const now = new Date().toISOString();
  const cleanAmount = roundMoney(input.amount);
  const cleanName = input.name.trim();
  const cleanCategory = input.category.trim();
  const cleanDescription = input.description.trim();
  const cleanReceipt = input.receiptNo?.trim() || undefined;

  return {
    id: existingId ?? generateId(input.type === 'income' ? 'inc' : 'exp'),
    type: input.type,
    date: input.date.trim(),
    name: cleanName,
    category: cleanCategory,
    amount: cleanAmount,
    description: cleanDescription,
    receiptNo: cleanReceipt,
    fingerprint: computeTransactionFingerprint({
      type: input.type,
      date: input.date,
      name: cleanName,
      category: cleanCategory,
      amount: cleanAmount,
      description: cleanDescription,
    }),
    createdAt: prevCreatedAt ?? now,
    updatedAt: now,
  };
}

export async function initializeAndLoadDatabase(): Promise<HydratedState> {
  const db = await getDb();
  const meta = (await db.get('settings', KEYS.meta)) as AppMetaSetting | undefined;

  if (!meta?.initialized) {
    const defaultCats = buildDefaultCategories();
    const defaultProfile = DEFAULT_MOSQUE_PROFILE;
    const defaultOB = getDefaultOpeningBalance();
    const defaultSec = await createSecuritySetting(DEFAULT_ADMIN_PIN, true);
    const sampleInputs = buildSampleTransactionInputs();

    const tx = db.transaction(['categories', 'transactions', 'settings'], 'readwrite');
    for (const cat of defaultCats) {
      await tx.objectStore('categories').put(cat);
    }

    const baseTime = Date.now() - sampleInputs.length * 1000;
    for (let i = 0; i < sampleInputs.length; i += 1) {
      const stamp = new Date(baseTime + i * 1000).toISOString();
      const record = buildTransactionFromInput(sampleInputs[i], undefined, stamp);
      await tx.objectStore('transactions').put(record);
    }

    const initialMeta: AppMetaSetting = {
      initialized: true,
      usingSampleData: true,
    };

    await tx.objectStore('settings').put(defaultProfile, KEYS.mosqueProfile);
    await tx.objectStore('settings').put(defaultOB, KEYS.openingBalance);
    await tx.objectStore('settings').put(defaultSec, KEYS.security);
    await tx.objectStore('settings').put(initialMeta, KEYS.meta);
    await tx.done;
  }

  // Request persistent storage on Android / modern browsers so data is not evicted
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    navigator.storage.persist().catch(() => {
      // Non-blocking best-effort
    });
  }

  const [transactions, categories, mosqueProfile, openingBalance, security, finalMeta] =
    await Promise.all([
      db.getAll('transactions'),
      db.getAll('categories'),
      db.get('settings', KEYS.mosqueProfile) as Promise<MosqueProfile | undefined>,
      db.get('settings', KEYS.openingBalance) as Promise<OpeningBalanceSetting | undefined>,
      db.get('settings', KEYS.security) as Promise<SecuritySetting | undefined>,
      db.get('settings', KEYS.meta) as Promise<AppMetaSetting | undefined>,
    ]);

  const resolvedSec = security ?? (await createSecuritySetting(DEFAULT_ADMIN_PIN, true));

  return {
    transactions,
    categories,
    mosqueProfile: mosqueProfile ?? DEFAULT_MOSQUE_PROFILE,
    openingBalance: openingBalance ?? getDefaultOpeningBalance(),
    security: resolvedSec,
    meta: finalMeta ?? { initialized: true, usingSampleData: false },
  };
}

export class DuplicateTransactionError extends Error {
  existing: Transaction;
  constructor(existing: Transaction) {
    super('یہ ٹرانزیکشن پہلے سے موجود ہے۔ ڈپلیکیٹ اندراج کی اجازت نہیں ہے۔');
    this.name = 'DuplicateTransactionError';
    this.existing = existing;
  }
}

export async function addTransactionRecord(input: TransactionInput): Promise<Transaction> {
  const db = await getDb();
  const all = await db.getAll('transactions');
  const dup = findDuplicateTransaction(all, input);
  if (dup) {
    throw new DuplicateTransactionError(dup);
  }
  const record = buildTransactionFromInput(input);
  await db.put('transactions', record);
  return record;
}

export async function updateTransactionRecord(
  id: string,
  input: TransactionInput
): Promise<Transaction> {
  const db = await getDb();
  const existing = await db.get('transactions', id);
  if (!existing) {
    throw new Error('ترمیم کے لیے مطلوبہ ریکارڈ نہیں ملا۔');
  }
  const all = await db.getAll('transactions');
  const dup = findDuplicateTransaction(all, input, id);
  if (dup) {
    throw new DuplicateTransactionError(dup);
  }
  const updated = buildTransactionFromInput(input, id, existing.createdAt);
  await db.put('transactions', updated);
  return updated;
}

export async function deleteTransactionRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('transactions', id);
}

export async function addCategoryRecord(
  type: TransactionType,
  rawName: string
): Promise<CategoryItem> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name) {
    throw new Error('براہ کرم زمرہ کا نام درج کریں۔');
  }
  const db = await getDb();
  const existing = await db.getAll('categories');
  const norm = normalizeText(name);
  if (existing.some((c) => c.type === type && normalizeText(c.name) === norm)) {
    throw new Error('یہ زمرہ پہلے سے موجود ہے۔');
  }
  const item: CategoryItem = {
    id: generateId(type === 'income' ? 'cat-inc' : 'cat-exp'),
    type,
    name,
    isDefault: false,
    createdAt: new Date().toISOString(),
  };
  await db.put('categories', item);
  return item;
}

export async function deleteCategoryRecord(id: string): Promise<void> {
  const db = await getDb();
  const cat = await db.get('categories', id);
  if (!cat) return;
  if (cat.isDefault) {
    throw new Error('بنیادی (ڈیفالٹ) زمرہ حذف نہیں کیا جا سکتا۔');
  }
  const transactions = await db.getAll('transactions');
  const used = transactions.some((tx) => tx.type === cat.type && tx.category === cat.name);
  if (used) {
    throw new Error('یہ زمرہ موجودہ ریکارڈ میں استعمال ہو رہا ہے، اس لیے حذف نہیں کیا جا سکتا۔');
  }
  await db.delete('categories', id);
}

export async function saveOpeningBalanceSetting(
  setting: OpeningBalanceSetting
): Promise<OpeningBalanceSetting> {
  const db = await getDb();
  const clean: OpeningBalanceSetting = {
    amount: roundMoney(setting.amount),
    date: setting.date.trim(),
    note: setting.note.trim(),
    updatedAt: new Date().toISOString(),
  };
  await db.put('settings', clean, KEYS.openingBalance);
  return clean;
}

export async function saveMosqueProfileSetting(profile: MosqueProfile): Promise<MosqueProfile> {
  const db = await getDb();
  const clean: MosqueProfile = {
    name: profile.name.trim() || DEFAULT_MOSQUE_PROFILE.name,
    address: profile.address.trim() || DEFAULT_MOSQUE_PROFILE.address,
    appName: profile.appName.trim() || DEFAULT_MOSQUE_PROFILE.appName,
    phone: profile.phone?.trim() || '',
    registrationNote: profile.registrationNote?.trim() || '',
  };
  await db.put('settings', clean, KEYS.mosqueProfile);
  return clean;
}

export async function saveSecuritySetting(setting: SecuritySetting): Promise<SecuritySetting> {
  const db = await getDb();
  await db.put('settings', setting, KEYS.security);
  return setting;
}

export async function markSampleDataFlag(usingSampleData: boolean): Promise<AppMetaSetting> {
  const db = await getDb();
  const prev = ((await db.get('settings', KEYS.meta)) as AppMetaSetting | undefined) ?? {
    initialized: true,
    usingSampleData: false,
  };
  const next: AppMetaSetting = { ...prev, initialized: true, usingSampleData };
  await db.put('settings', next, KEYS.meta);
  return next;
}

export async function exportDatabaseSnapshot(): Promise<AppDatabaseSnapshot> {
  const db = await getDb();
  const [transactions, categories, mosqueProfile, openingBalance, security, meta] =
    await Promise.all([
      db.getAll('transactions'),
      db.getAll('categories'),
      db.get('settings', KEYS.mosqueProfile) as Promise<MosqueProfile | undefined>,
      db.get('settings', KEYS.openingBalance) as Promise<OpeningBalanceSetting | undefined>,
      db.get('settings', KEYS.security) as Promise<SecuritySetting | undefined>,
      db.get('settings', KEYS.meta) as Promise<AppMetaSetting | undefined>,
    ]);

  const exportedAt = new Date().toISOString();
  const nextMeta: AppMetaSetting = {
    initialized: true,
    usingSampleData: meta?.usingSampleData ?? false,
    lastBackupAt: exportedAt,
  };
  await db.put('settings', nextMeta, KEYS.meta);

  return {
    app: 'Masjid Madina Accounts',
    schemaVersion: 1,
    exportedAt,
    mosqueProfile: mosqueProfile ?? DEFAULT_MOSQUE_PROFILE,
    openingBalance: openingBalance ?? getDefaultOpeningBalance(),
    categories,
    transactions,
    security,
  };
}

export async function restoreDatabaseSnapshot(
  snapshot: AppDatabaseSnapshot,
  mode: 'replace' | 'merge' = 'replace'
): Promise<HydratedState> {
  const db = await getDb();
  const tx = db.transaction(['transactions', 'categories', 'settings'], 'readwrite');

  if (mode === 'replace') {
    await tx.objectStore('transactions').clear();
    await tx.objectStore('categories').clear();

    for (const cat of snapshot.categories) {
      await tx.objectStore('categories').put(cat);
    }
    for (const record of snapshot.transactions) {
      const normalized: Transaction = {
        ...record,
        fingerprint:
          record.fingerprint ||
          computeTransactionFingerprint({
            type: record.type,
            date: record.date,
            name: record.name ?? '',
            category: record.category,
            amount: record.amount,
            description: record.description ?? '',
          }),
      };
      await tx.objectStore('transactions').put(normalized);
    }
    await tx.objectStore('settings').put(snapshot.mosqueProfile, KEYS.mosqueProfile);
    await tx.objectStore('settings').put(snapshot.openingBalance, KEYS.openingBalance);
    if (snapshot.security) {
      await tx.objectStore('settings').put(snapshot.security, KEYS.security);
    }
  } else {
    // Merge mode skips duplicate fingerprints and duplicate category names
    const existingCats = await tx.objectStore('categories').getAll();
    const catKeys = new Set(existingCats.map((c) => `${c.type}:${normalizeText(c.name)}`));
    for (const cat of snapshot.categories) {
      const k = `${cat.type}:${normalizeText(cat.name)}`;
      if (!catKeys.has(k)) {
        await tx.objectStore('categories').put(cat);
        catKeys.add(k);
      }
    }

    const existingTxs = await tx.objectStore('transactions').getAll();
    const fps = new Set(existingTxs.map((t) => t.fingerprint));
    for (const record of snapshot.transactions) {
      const fp =
        record.fingerprint ||
        computeTransactionFingerprint({
          type: record.type,
          date: record.date,
          name: record.name ?? '',
          category: record.category,
          amount: record.amount,
          description: record.description ?? '',
        });
      if (!fps.has(fp)) {
        await tx.objectStore('transactions').put({ ...record, fingerprint: fp });
        fps.add(fp);
      }
    }
  }

  const nextMeta: AppMetaSetting = {
    initialized: true,
    usingSampleData: false,
    lastBackupAt: new Date().toISOString(),
  };
  await tx.objectStore('settings').put(nextMeta, KEYS.meta);
  await tx.done;

  return initializeAndLoadDatabase();
}

export async function clearAllTransactionsAndResetBalance(): Promise<void> {
  const db = await getDb();
  const tx = db.transaction(['transactions', 'settings'], 'readwrite');
  await tx.objectStore('transactions').clear();
  const resetOB: OpeningBalanceSetting = {
    amount: 0,
    date: new Date().toISOString().slice(0, 10),
    note: '',
    updatedAt: new Date().toISOString(),
  };
  await tx.objectStore('settings').put(resetOB, KEYS.openingBalance);
  const prevMeta = ((await tx.objectStore('settings').get(KEYS.meta)) as AppMetaSetting | undefined) ?? {
    initialized: true,
    usingSampleData: false,
  };
  await tx
    .objectStore('settings')
    .put({ ...prevMeta, initialized: true, usingSampleData: false }, KEYS.meta);
  await tx.done;
}

export async function loadFreshSampleTransactions(): Promise<void> {
  const db = await getDb();
  const sampleInputs = buildSampleTransactionInputs();
  const defaultOB = getDefaultOpeningBalance();
  const tx = db.transaction(['transactions', 'settings'], 'readwrite');
  await tx.objectStore('transactions').clear();
  const baseTime = Date.now() - sampleInputs.length * 1000;
  for (let i = 0; i < sampleInputs.length; i += 1) {
    const stamp = new Date(baseTime + i * 1000).toISOString();
    await tx
      .objectStore('transactions')
      .put(buildTransactionFromInput(sampleInputs[i], undefined, stamp));
  }
  await tx.objectStore('settings').put(defaultOB, KEYS.openingBalance);
  await tx
    .objectStore('settings')
    .put({ initialized: true, usingSampleData: true } satisfies AppMetaSetting, KEYS.meta);
  await tx.done;
}
