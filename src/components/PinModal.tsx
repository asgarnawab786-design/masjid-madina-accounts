import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { LOGO_URL } from '../constants/defaults';
import type { MosqueProfile, SecuritySetting } from '../types/accounting';
import { verifyPin } from '../utils/security';

interface PinModalProps {
  open: boolean;
  mosque: MosqueProfile;
  security: SecuritySetting;
  onSuccess: () => void;
  onClose: () => void;
}

export function PinModal({ open, mosque, security, onSuccess, onClose }: PinModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!pin.trim()) {
      setError('براہ کرم ایڈمن پن کوڈ درج کریں۔');
      return;
    }
    setChecking(true);
    try {
      const ok = await verifyPin(pin.trim(), security);
      if (ok) {
        setPin('');
        onSuccess();
      } else {
        setError('غلط پن کوڈ! براہ کرم دوبارہ کوشش کریں۔');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="pin-modal-title">
      <div className="modal-card">
        <img src={LOGO_URL} alt={mosque.name} className="modal-logo" />
        <h3 id="pin-modal-title" className="modal-title">
          ایڈمن لاگ ان
        </h3>
        <p className="modal-text">
          {mosque.name} کے ریکارڈ میں اندراج، ترمیم یا حذف کے لیے پن کوڈ درج کریں۔
        </p>

        <form onSubmit={handleSubmit}>
          <input
            id="admin-pin-input"
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, ''));
              setError('');
            }}
            placeholder="••••"
            className="pin-input"
            autoFocus
            aria-label="ایڈمن پن کوڈ"
          />

          {security.isDefaultPin && (
            <p
              style={{
                fontSize: '0.78rem',
                color: 'var(--emerald-800)',
                background: 'var(--emerald-50)',
                border: '1px solid var(--surplus-border)',
                borderRadius: 10,
                padding: '6px 10px',
                marginBottom: 12,
              }}
            >
              پہلی مرتبہ لاگ ان کے لیے ڈیفالٹ پن کوڈ:{' '}
              <strong className="num" dir="ltr">
                1234
              </strong>{' '}
              (بعد میں ترتیبات سے تبدیل کر سکتے ہیں)
            </p>
          )}

          {error && (
            <div className="form-error" style={{ justifyContent: 'center', marginBottom: 12 }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 4 }} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <button
              id="admin-pin-submit-btn"
              type="submit"
              className="btn btn-primary"
              disabled={checking}
            >
              <ShieldCheck size={17} />
              <span>{checking ? 'تصدیق ہو رہی ہے...' : 'لاگ ان کریں'}</span>
            </button>
            <button
              id="admin-pin-cancel-btn"
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setPin('');
                setError('');
                onClose();
              }}
            >
              صرف مشاہدہ جاری رکھیں
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
