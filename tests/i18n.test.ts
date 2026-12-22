/// <reference types="jest" />
import en from '@/lib/i18n/locales/en.json';
import gu from '@/lib/i18n/locales/gu.json';
import hi from '@/lib/i18n/locales/hi.json';

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v as Record<string, unknown>, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

describe('Multilingual localization parity (en / hi / gu)', () => {
  test('Hindi and Gujarati bundles have identical keys to English and non-empty strings', () => {
    const enKeys = flattenKeys(en);
    const hiKeys = flattenKeys(hi);
    const guKeys = flattenKeys(gu);

    expect(hiKeys).toEqual(enKeys);
    expect(guKeys).toEqual(enKeys);

    for (const key of enKeys) {
      const parts = key.split('.');
      const hiVal = parts.reduce<any>((acc, p) => acc?.[p], hi);
      const guVal = parts.reduce<any>((acc, p) => acc?.[p], gu);
      expect(typeof hiVal).toBe('string');
      expect(hiVal.trim().length).toBeGreaterThan(0);
      expect(typeof guVal).toBe('string');
      expect(guVal.trim().length).toBeGreaterThan(0);
    }
  });
});
