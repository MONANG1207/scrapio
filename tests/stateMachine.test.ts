/// <reference types="jest" />
import {
  canTransitionListing,
  canTransitionOffer,
  canTransitionTransaction,
  canTransitionTransport,
} from '@/lib/transitions/stateMachine';

describe('Status transition governance matrix', () => {
  test('seller can submit draft listing but cannot approve it', () => {
    expect(canTransitionListing('draft', 'submitted', 'seller')).toBe(true);
    expect(canTransitionListing('submitted', 'approved', 'seller')).toBe(false);
    expect(canTransitionListing('under_review', 'approved', 'admin')).toBe(true);
  });

  test('buyer cannot alter transport status while operations can schedule planning jobs', () => {
    expect(canTransitionTransport('planning', 'scheduled', 'buyer')).toBe(false);
    expect(canTransitionTransport('planning', 'scheduled', 'seller')).toBe(false);
    expect(canTransitionTransport('planning', 'scheduled', 'operations')).toBe(true);
    expect(canTransitionTransport('delivered', 'planning', 'admin')).toBe(false);
  });

  test('expired offers cannot be accepted', () => {
    const pastIso = '2020-01-01T00:00:00Z';
    const futureIso = '2099-01-01T00:00:00Z';
    expect(canTransitionOffer('submitted', 'accepted', 'seller', pastIso)).toBe(false);
    expect(canTransitionOffer('submitted', 'accepted', 'seller', futureIso)).toBe(true);
  });

  test('only admin can confirm pending transactions', () => {
    expect(canTransitionTransaction('pending_confirmation', 'confirmed', 'seller')).toBe(false);
    expect(canTransitionTransaction('pending_confirmation', 'confirmed', 'buyer')).toBe(false);
    expect(canTransitionTransaction('pending_confirmation', 'confirmed', 'admin')).toBe(true);
  });
});
