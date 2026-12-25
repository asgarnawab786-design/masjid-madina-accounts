import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Database,
  Download,
  Lock,
  Save,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import type {
  AppDatabaseSnapshot,
  AppMetaSetting,
  MosqueProfile,
  OpeningBalanceSetting,
  SecuritySetting,
} from '../types/accounting';
import { validateBackupSnapshot } from '../utils/accounting';
import { downloadBlob, formatDisplayDate, formatPKR } from '../utils/format';
import { createSecuritySetting, isValidPinFormat, verifyPin } from '../utils/security';

interface SettingsViewProps {
  mosque: MosqueProfile;
  openingBalance: OpeningBalanceSetting;
  security: SecuritySetting;
  meta: AppMetaSetting;
  transactionCount: number;
  categoryCount: number;
  isAdmin: boolean;
  onRequestLogin: () => void;
  onSaveOpeningBalance: (setting: OpeningBalanceSetting) => Promise<void>;
  onSaveMosqueProfile: (profile: MosqueProfile) => Promise<void>;
  onSaveSecurity: (setting: SecuritySetting) => Promise<void>;
  onExportBackup: () => Promise<AppDatabaseSnapshot>;
  onRestoreBackup: (snapshot: AppDatabaseSnapshot, mode: 'replace' | 'merge') => Promise<void>;
  onRequestClearData: () => void;
  onLoadSampleData: () => Promise<void>;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function SettingsView({
  mosque,
  openingBalance,
  security,
  meta,
  transactionCount,
  categoryCount,
  isAdmin,
  onRequestLogin,
  onSaveOpeningBalance,
  onSaveMosqueProfile,
  onSaveSecurity,
  onExportBackup,
  onRestoreBackup,
  onRequestClearData,
  onLoadSampleData,
  canInstallPwa,
  onInstallPwa,
  onNotify,
}: SettingsViewProps) {
  // Opening Balance State
  const [obAmount, setObAmount] = useState(String(openingBalance.amount));
  const [obDate, setObDate] = useState(openingBalance.date);
  const [obNote, setObNote] = useState(openingBalance.note);

  // Mosque Info State
  const [mName, setMName] = useState(mosque.name);
  const [mAddr, setMAddr] = useState(mosque.address);
  const [mPhone, setMPhone] = useState(mosque.phone ?? '');

  // PIN Change State
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinMsg, setPinMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Backup Restore Preview
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingSnapshot, setPendingSnapshot] = useState<AppDatabaseSnapshot | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');

  const handleSaveOB = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return onRequestLogin();
    const parsed = Number(obAmount);
    if (!Number.isFinite(parsed)) {
      onNotify('براہ کرم درست ابتدائی رقم درج کریں۔', true);
      return;
    }
    if (!obDate) {
      onNotify('براہ کرم ابتدائی بقایا کی تاریخ منتخب کریں۔', true);
      return;
    }
    await onSaveOpeningBalance({
      amount: parsed,
      date: obDate,
      note: obNote,
      updatedAt: new Date().toISOString(),
    });
    onNotify('ابتدائی بقایا محفوظ ہو گیا اور تمام حسابات اپ ڈیٹ کر دیے گئے۔');
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return onRequestLogin();
    await onSaveMosqueProfile({
      ...mosque,
      name: mName,
      address: mAddr,
      phone: mPhone,
    });
    onNotify('مسجد کی معلومات کامیابی سے محفوظ ہو گئیں۔');
  };

  const handleChangePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return onRequestLogin();
    setPinMsg(null);

    const ok = await verifyPin(currentPin.trim(), security);
    if (!ok) {
      setPinMsg({ kind: 'err', text: 'موجودہ پن کوڈ درست نہیں ہے۔' });
      return;
    }
    if (!isValidPinFormat(newPin)) {
      setPinMsg({ kind: 'err', text: 'نیا پن کوڈ 4 سے 6 ہندسوں (نمبرز) پر مشتمل ہونا چاہیے۔' });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMsg({ kind: 'err', text: 'نیا پن کوڈ اور تصدیقی پن کوڈ آپس میں نہیں ملتے۔' });
      return;
    }

    const updated = await createSecuritySetting(newPin.trim(), false);
    await onSaveSecurity(updated);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setPinMsg({ kind: 'ok', text: 'ایڈمن پن کوڈ کامیابی سے تبدیل کر دیا گیا۔' });
  };

  const handleDownloadBackup = async () => {
    const snap = await onExportBackup();
    const json = JSON.stringify(snap, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `Masjid-Madina-Backup-${new Date().toISOString().slice(0, 10)}.json`);
    onNotify('مکمل ڈیٹا بیس بیک اپ فائل ڈاؤن لوڈ ہو گئی۔');
  };

  const handleFilePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const check = validateBackupSnapshot(parsed);
      if (!check.valid || !check.snapshot) {
        onNotify(check.error ?? 'بیک اپ فائل درست نہیں ہے۔', true);
        return;
      }
      setPendingSnapshot(check.snapshot);
    } catch {
      onNotify('بیک اپ فائل پڑھنے میں خرابی۔ براہ کرم درست JSON فائل منتخب کریں۔', true);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async () => {
    if (!isAdmin) return onRequestLogin();
    if (!pendingSnapshot) return;
    await onRestoreBackup(pendingSnapshot, restoreMode);
    setPendingSnapshot(null);
    onNotify('ڈیٹا بیس کامیابی سے بحال کر دیا گیا۔');
  };

  return (
    <div>
      <header className="page-header">
        <div>
          <h1 className="page-title">ترتیبات، بیک اپ اور سیکیورٹی</h1>
          <p className="page-desc">
            ابتدائی بقایا، آف لائن ڈیٹا بیس بیک اپ و بحالی، ایڈمن پن کوڈ اور موبائل انسٹالیشن۔
          </p>
        </div>
        {!isAdmin && (
          <button type="button" className="btn btn-primary" onClick={onRequestLogin}>
            <Lock size={16} />
            <span>ایڈمن لاگ ان</span>
          </button>
        )}
      </header>

      <div className="grid-equal-2">
        {/* Opening Balance */}
        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Wallet size={20} />
              <span>ابتدائی بقایا (Opening Balance)</span>
            </h2>
          </div>
          <form onSubmit={handleSaveOB}>
            <div className="form-field" style={{ marginBottom: 12 }}>
              <label className="form-label" htmlFor="ob-amount">ابتدائی رقم (PKR)</label>
              <input
                id="ob-amount"
                type="number"
                step="any"
                className="form-input form-input-num"
                value={obAmount}
                onChange={(e) => setObAmount(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 12 }}>
              <label className="form-label" htmlFor="ob-date">مؤثر تاریخ</label>
              <input
                id="ob-date"
                type="date"
                className="form-input form-input-num"
                value={obDate}
                onChange={(e) => setObDate(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 14 }}>
              <label className="form-label" htmlFor="ob-note">وضاحت</label>
              <input
                id="ob-note"
                type="text"
                className="form-input"
                placeholder="سابقہ رجسٹر سے منتقل شدہ رقم..."
                value={obNote}
                onChange={(e) => setObNote(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <button id="save-opening-balance-btn" type="submit" className="btn btn-primary" disabled={!isAdmin}>
              <Save size={16} />
              <span>ابتدائی بقایا محفوظ کریں</span>
            </button>
          </form>
        </section>

        {/* Admin PIN Security */}
        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <ShieldCheck size={20} />
              <span>ایڈمن پن کوڈ تبدیلی</span>
            </h2>
            {security.isDefaultPin && <span className="status-tag status-gold">ڈیفالٹ پن فعال</span>}
          </div>
          <form onSubmit={handleChangePin}>
            <div className="form-field" style={{ marginBottom: 10 }}>
              <label className="form-label" htmlFor="cur-pin">موجودہ پن کوڈ</label>
              <input
                id="cur-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="form-input form-input-num"
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                disabled={!isAdmin}
                placeholder="••••"
              />
            </div>
            <div className="form-field" style={{ marginBottom: 10 }}>
              <label className="form-label" htmlFor="new-pin">نیا پن کوڈ (4 تا 6 ہندسے)</label>
              <input
                id="new-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="form-input form-input-num"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                disabled={!isAdmin}
                placeholder="••••"
              />
            </div>
            <div className="form-field" style={{ marginBottom: 12 }}>
              <label className="form-label" htmlFor="confirm-pin">نیا پن کوڈ دوبارہ لکھیں</label>
              <input
                id="confirm-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="form-input form-input-num"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                disabled={!isAdmin}
                placeholder="••••"
              />
            </div>
            {pinMsg && (
              <div className={pinMsg.kind === 'ok' ? 'form-success' : 'form-error'} style={{ marginBottom: 10 }}>
                <span>{pinMsg.text}</span>
              </div>
            )}
            <button id="change-pin-btn" type="submit" className="btn btn-primary" disabled={!isAdmin}>
              <Lock size={16} />
              <span>پن کوڈ تبدیل کریں</span>
            </button>
          </form>
        </section>
      </div>

      {/* Database Backup & Restore */}
      <section className="panel" style={{ marginTop: 20 }}>
        <div className="panel-header">
          <h2 className="panel-title">
            <Database size={20} />
            <span>آف لائن ڈیٹا بیس (IndexedDB) بیک اپ اور بحالی</span>
          </h2>
          <span className="status-tag status-surplus">مقامی مستقل اسٹوریج فعال</span>
        </div>

        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: 14 }}>
          تمام ریکارڈز مستقل طور پر آپ کے موبائل/کمپیوٹر میں محفوظ رہتے ہیں اور ریفریش کرنے سے ضائع نہیں ہوتے۔
          اضافی حفاظت کے لیے باقاعدگی سے بیک اپ فائل ڈاؤن لوڈ کر کے محفوظ رکھیں۔
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
          <span className="status-tag status-neutral">ٹرانزیکشنز: {transactionCount}</span>
          <span className="status-tag status-neutral">زمرہ جات: {categoryCount}</span>
          <span className="status-tag status-gold">
            ابتدائی بقایا: <span className="num" dir="ltr">{formatPKR(openingBalance.amount)}</span>
          </span>
          {meta.lastBackupAt && (
            <span className="status-tag status-surplus">
              آخری بیک اپ: {formatDisplayDate(meta.lastBackupAt.slice(0, 10))}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button id="backup-download-btn" type="button" className="btn btn-primary" onClick={handleDownloadBackup}>
            <Download size={17} />
            <span>بیک اپ ڈاؤن لوڈ کریں (JSON)</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleFilePick}
          />
          <button
            id="backup-restore-btn"
            type="button"
            className="btn btn-secondary"
            onClick={() => (isAdmin ? fileInputRef.current?.click() : onRequestLogin())}
          >
            <Upload size={17} />
            <span>بیک اپ بحال کریں</span>
          </button>

          <button
            id="load-sample-btn"
            type="button"
            className="btn btn-secondary"
            onClick={() => (isAdmin ? onLoadSampleData() : onRequestLogin())}
          >
            نمونہ ریکارڈ لوڈ کریں
          </button>

          <button
            id="clear-all-data-btn"
            type="button"
            className="btn btn-danger"
            onClick={() => (isAdmin ? onRequestClearData() : onRequestLogin())}
          >
            <Trash2 size={16} />
            <span>تمام ٹرانزیکشنز صاف کریں</span>
          </button>
        </div>

        {pendingSnapshot && (
          <div
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 12,
              background: 'var(--gold-50)',
              border: '1px solid var(--gold-200)',
            }}
          >
            <h3 style={{ fontSize: '1rem', color: 'var(--emerald-900)', marginBottom: 6 }}>
              بیک اپ فائل بحالی کی تصدیق
            </h3>
            <p style={{ fontSize: '0.84rem', marginBottom: 10 }}>
              فائل کی تاریخ: {formatDisplayDate(pendingSnapshot.exportedAt.slice(0, 10))} | ٹرانزیکشنز:{' '}
              {pendingSnapshot.transactions.length} | زمرہ جات: {pendingSnapshot.categories.length}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 12 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="radio"
                  name="restore-mode"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                />
                موجودہ ڈیٹا تبدیل کر دیں (Replace)
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem' }}>
                <input
                  type="radio"
                  name="restore-mode"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                />
                صرف نئے اندراجات شامل کریں (Merge)
              </label>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirmRestore}>
                بحالی کی تصدیق کریں
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPendingSnapshot(null)}>
                منسوخ کریں
              </button>
            </div>
          </div>
        )}
      </section>

      <div className="grid-equal-2">
        {/* Mosque Profile */}
        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">مسجد کی معلومات (رپورٹ ہیڈر)</h2>
          </div>
          <form onSubmit={handleSaveProfile}>
            <div className="form-field" style={{ marginBottom: 10 }}>
              <label className="form-label" htmlFor="mosque-name-input">مسجد کا نام</label>
              <input
                id="mosque-name-input"
                type="text"
                className="form-input"
                value={mName}
                onChange={(e) => setMName(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 10 }}>
              <label className="form-label" htmlFor="mosque-addr-input">مکمل پتہ</label>
              <input
                id="mosque-addr-input"
                type="text"
                className="form-input"
                value={mAddr}
                onChange={(e) => setMAddr(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <div className="form-field" style={{ marginBottom: 14 }}>
              <label className="form-label" htmlFor="mosque-phone-input">رابطہ نمبر (اختیاری)</label>
              <input
                id="mosque-phone-input"
                type="text"
                className="form-input form-input-num"
                placeholder="0300-1234567"
                value={mPhone}
                onChange={(e) => setMPhone(e.target.value)}
                disabled={!isAdmin}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={!isAdmin}>
              <Save size={16} />
              <span>معلومات محفوظ کریں</span>
            </button>
          </form>
        </section>

        {/* Android PWA Installation Card */}
        <section className="panel" style={{ marginBottom: 0 }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Smartphone size={20} />
              <span>موبائل پر انسٹال کریں (Android PWA)</span>
            </h2>
          </div>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
            یہ ایپ اینڈرائیڈ موبائل پر بغیر پلے اسٹور کے ایک حقیقی ایپ کی طرح انسٹال ہوتی ہے اور بغیر انٹرنیٹ (آف لائن) مکمل کام کرتی ہے۔
          </p>
          <ul style={{ paddingRight: 20, fontSize: '0.84rem', color: 'var(--text-primary)', marginBottom: 14 }}>
            <li>موبائل میں Google Chrome کے اندر یہ ویب ایپ کھولیں۔</li>
            <li>اوپر دائیں طرف تین نقطوں (⋮) کے مینو پر ٹیپ کریں۔</li>
            <li>&quot;Add to Home screen&quot; یا &quot;Install app&quot; منتخب کریں۔</li>
            <li>مسجد مدینہ کے لوگو کے ساتھ ایپ ہوم اسکرین پر آ جائے گی۔</li>
          </ul>
          {canInstallPwa && (
            <button type="button" className="btn btn-gold" onClick={onInstallPwa}>
              <Smartphone size={17} />
              <span>ابھی موبائل پر انسٹال کریں</span>
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
