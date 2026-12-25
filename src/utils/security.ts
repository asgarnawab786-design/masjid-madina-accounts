import type { SecuritySetting } from '../types/accounting';

function fallbackHash(input: string): string {
  // Deterministic 256-bit-style multi-lane mixing fallback when crypto.subtle is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let h3 = 0x9e3779b9 ^ input.length;
  let h4 = 0x85ebca6b ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ (ch + i), 2246822507);
    h4 = Math.imul(h4 ^ (ch * 31), 3266489909);
  }
  const toHex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `fb-${toHex(h1)}${toHex(h2)}${toHex(h3)}${toHex(h4)}`;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const payload = `masjid-madina:${salt}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return fallbackHash(payload);
}

export function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function createSecuritySetting(
  pin: string,
  isDefaultPin: boolean
): Promise<SecuritySetting> {
  const salt = generateSalt();
  const pinHash = await hashPin(pin, salt);
  return {
    pinHash,
    salt,
    isDefaultPin,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyPin(pin: string, setting: SecuritySetting): Promise<boolean> {
  const candidate = await hashPin(pin, setting.salt);
  return candidate === setting.pinHash;
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin.trim());
}
