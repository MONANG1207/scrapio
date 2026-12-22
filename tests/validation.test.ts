/// <reference types="jest" />
import {
  businessProfileSchema,
  createListingSchema,
  loginSchema,
  submitOfferSchema,
} from '@/lib/validation/schemas';

describe('Validation schemas', () => {
  test('rejects invalid login credentials', () => {
    const res = loginSchema.safeParse({ email: 'not-an-email', password: '123' });
    expect(res.success).toBe(false);
  });

  test('validates optional GSTIN format strictly when provided', () => {
    const bad = businessProfileSchema.safeParse({
      displayName: 'Alpha Castings',
      legalName: 'Alpha Castings Pvt Ltd',
      businessType: 'factory',
      city: 'Rajkot',
      state: 'Gujarat',
      gstin: 'INVALIDGST',
    });
    expect(bad.success).toBe(false);

    const blank = businessProfileSchema.safeParse({
      displayName: 'Alpha Castings',
      legalName: 'Alpha Castings Pvt Ltd',
      businessType: 'factory',
      city: 'Rajkot',
      state: 'Gujarat',
      gstin: '',
    });
    expect(blank.success).toBe(true);
  });

  test('requires positive quantity for industrial scrap listings', () => {
    const res = createListingSchema.safeParse({
      categoryId: 'cat-ferrous',
      title: 'MS Turning Scrap',
      gradeOrCondition: 'Dry',
      quantity: 0,
      unit: 'MT',
      broadLocation: 'Rajkot',
      availabilityWindow: 'Mon-Sat',
      description: 'Segregated machine shop MS turnings.',
    });
    expect(res.success).toBe(false);
  });

  test('validates offer payload', () => {
    const res = submitOfferSchema.safeParse({
      offeredQuantity: '5',
      offeredPricePerUnit: '34000',
      priceBasis: 'Ex-Works',
      validityHours: '48',
      terms: 'Weighbridge slip at dispatch.',
    });
    expect(res.success).toBe(true);
  });
});
