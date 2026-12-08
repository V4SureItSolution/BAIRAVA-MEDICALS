export const MEDICINE_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Ointment',
  'Gel',
  'Cream',
  'Vial',
  'Soap',
  'Spray',
  'Injection',
  'Drops',
  'Others',
];

export const NON_PACKABLE_FORMS = new Set([
  'syrup',
  'ointment',
  'gel',
  'cream',
  'vial',
  'soap',
  'spray',
  'injection',
  'drops',
  'lotion',
  'powder',
  'solution',
  'suspension',
  'inhaler',
  'other',
  'others',
]);

export const PACKABLE_FORMS = new Set(['tablet', 'capsule']);

export const DEFAULT_GST_RATE = 5;

export const STORE_PHONE = '+91 63745 99607';

export const GST_RATES = [
  { value: 5, label: '+5% GST' },
  { value: 0, label: '0% (No GST)' },
  { value: 12, label: '+12% GST' },
  { value: 18, label: '+18% GST' },
];

export function normalizeStorePhone(phone) {
  const cleaned = String(phone || '').replace(/\s+/g, '');
  if (!cleaned || cleaned.includes('9840150118') || cleaned.includes('9865709626')) {
    return STORE_PHONE;
  }
  return phone;
}

export function toMonthInputValue(val) {
  if (!val) return '';
  const str = String(val).trim();
  const ym = str.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?$/);
  if (ym) {
    return `${ym[1]}-${ym[2].padStart(2, '0')}`;
  }
  const my = str.match(/^(\d{1,2})[-/](\d{4})$/);
  if (my) {
    return `${my[2]}-${my[1].padStart(2, '0')}`;
  }
  return '';
}

export function formatExpiryMonthYear(val) {
  if (!val) return '';
  const ym = toMonthInputValue(val);
  if (ym) {
    const [year, month] = ym.split('-');
    return `${month}/${year}`;
  }
  return String(val).trim();
}

export function sanitizeExpiryMonthYearInput(raw) {
  if (!raw) return '';
  const str = String(raw);
  const ym = str.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/);
  if (ym) {
    return `${ym[2]}/${ym[1]}`;
  }
  const digits = str.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 2) {
    return digits.length === 2 && str.endsWith('/') ? `${digits}/` : digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export function parseExpiryDate(val) {
  if (!val) return null;
  const ym = toMonthInputValue(val);
  if (ym) {
    const [year, month] = ym.split('-').map(Number);
    if (year > 0 && month >= 1 && month <= 12) {
      return new Date(year, month, 0, 23, 59, 59);
    }
  }
  const parsed = new Date(val);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function isPackableForm(formType, packSize = 1) {
  const norm = (formType || '').trim().toLowerCase();
  if (NON_PACKABLE_FORMS.has(norm)) return false;
  if (PACKABLE_FORMS.has(norm)) return true;
  return Number(packSize) > 1;
}

export function resolvePackSize(formType, packSize = 1) {
  const norm = (formType || '').trim().toLowerCase();
  if (NON_PACKABLE_FORMS.has(norm)) return 1;
  const parsed = parseInt(packSize, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

export function calcBuyWithGst(baseBuyPrice, gstRate) {
  const base = parseFloat(baseBuyPrice) || 0;
  const gst = parseFloat(gstRate) || 0;
  return Number((base * (1 + gst / 100)).toFixed(2));
}

export function calcUnitPrice(packPrice, packSize) {
  const price = parseFloat(packPrice) || 0;
  const pack = Math.max(1, parseInt(packSize, 10) || 1);
  return Number((price / pack).toFixed(2));
}
