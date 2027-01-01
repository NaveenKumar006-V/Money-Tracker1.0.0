import { CURRENCIES, type CurrencyCode } from '../types/models';

export const getMinorFactor = (currency: CurrencyCode): number => {
  const units = CURRENCIES[currency]?.minorUnits ?? 2;
  return 10 ** units;
};

/**
 * Decimal-safe string parser to integer minor units (no floating-point arithmetic drift).
 * Supports inputs like "1250", "1,250.5", "₹1,250.75", "-50.20".
 */
export function parseToMinor(raw: string | number, currency: CurrencyCode, allowNegative = false): number | null {
  const meta = CURRENCIES[currency] ?? CURRENCIES.INR;
  const cleaned = String(raw).replace(/[,\s₹$€£¥A-Za-z]/g, '').trim();
  if (!cleaned) return null;

  const pattern = allowNegative ? /^-?\d+(\.\d+)?$/ : /^\d+(\.\d+)?$/;
  if (!pattern.test(cleaned)) return null;

  const isNeg = cleaned.startsWith('-');
  const unsigned = isNeg ? cleaned.slice(1) : cleaned;
  const [wholePart, fracPart = ''] = unsigned.split('.');

  if (fracPart.length > meta.minorUnits) {
    // Reject extra decimal digits beyond currency precision to avoid silent rounding surprises.
    if (!/^0+$/.test(fracPart.slice(meta.minorUnits))) {
      // Round safely via string slice only if user explicitly passed trailing zeroes? Better reject.
      return null;
    }
  }

  const paddedFrac = fracPart.padEnd(meta.minorUnits, '0').slice(0, meta.minorUnits);
  const combined = wholePart + paddedFrac;
  const num = Number(combined);
  if (!Number.isSafeInteger(num)) return null;

  return isNeg ? -num : num;
}

export function minorToInputString(minor: number, currency: CurrencyCode): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.INR;
  if (meta.minorUnits === 0) return String(Math.trunc(minor));
  const factor = getMinorFactor(currency);
  const neg = minor < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(minor));
  const whole = Math.floor(abs / factor);
  const frac = String(abs % factor).padStart(meta.minorUnits, '0');
  return frac === '00' ? `${neg}${whole}` : `${neg}${whole}.${frac}`;
}

export function formatMoney(
  minor: number,
  currency: CurrencyCode = 'INR',
  options?: { showDecimals?: 'auto' | 'always' | 'never'; showSign?: boolean }
): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.INR;
  const factor = getMinorFactor(currency);
  const absMinor = Math.abs(Math.trunc(minor));
  const showDecimals = options?.showDecimals ?? 'auto';
  const hasFrac = meta.minorUnits > 0 && absMinor % factor !== 0;
  const minFrac = showDecimals === 'always' ? meta.minorUnits : showDecimals === 'auto' && hasFrac ? meta.minorUnits : 0;
  const maxFrac = showDecimals === 'never' ? 0 : meta.minorUnits;

  // Format integer and fractional parts separately to prevent float artifacts.
  const whole = Math.floor(absMinor / factor);
  const frac = absMinor % factor;
  const wholeFormatted = new Intl.NumberFormat(meta.locale, {
    maximumFractionDigits: 0,
  }).format(whole);

  let numberStr = wholeFormatted;
  if (maxFrac > 0 && (hasFrac || minFrac > 0)) {
    numberStr += '.' + String(frac).padStart(meta.minorUnits, '0').slice(0, maxFrac);
  }

  const sign = minor < 0 ? '−' : options?.showSign && minor > 0 ? '+' : '';
  return `${sign}${meta.symbol}${numberStr}`;
}

export function formatMoneyPlain(minor: number, currency: CurrencyCode = 'INR'): string {
  const meta = CURRENCIES[currency] ?? CURRENCIES.INR;
  const factor = getMinorFactor(currency);
  const absMinor = Math.abs(Math.trunc(minor));
  const neg = minor < 0 ? '-' : '';
  if (meta.minorUnits === 0) return `${neg}${absMinor}`;
  const whole = Math.floor(absMinor / factor);
  const frac = String(absMinor % factor).padStart(meta.minorUnits, '0');
  return `${neg}${whole}.${frac}`;
}

export function safeAdd(a: number, b: number): number {
  return Math.trunc(a) + Math.trunc(b);
}

export function safeSub(a: number, b: number): number {
  return Math.trunc(a) - Math.trunc(b);
}

export function percentOf(part: number, total: number): number {
  if (total <= 0) return part > 0 ? 100 : 0;
  return Math.round((part * 1000) / total) / 10;
}
