import type {
  ListingStatus,
  OfferStatus,
  TransactionStatus,
  TransportStatus,
  UserRole,
} from '@/types/domain';

export const LISTING_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  draft: ['submitted', 'closed'],
  submitted: ['under_review', 'changes_requested', 'closed'],
  under_review: ['approved', 'changes_requested', 'rejected'],
  approved: ['matched', 'closed'],
  changes_requested: ['submitted', 'closed'],
  rejected: [],
  matched: ['closed'],
  closed: [],
};

export const OFFER_TRANSITIONS: Record<OfferStatus, OfferStatus[]> = {
  submitted: ['under_review', 'accepted', 'rejected', 'countered', 'withdrawn', 'expired'],
  under_review: ['accepted', 'rejected', 'countered', 'withdrawn', 'expired'],
  countered: ['accepted', 'rejected', 'countered', 'withdrawn', 'expired'],
  accepted: [],
  rejected: [],
  withdrawn: [],
  expired: [],
};

export const TRANSACTION_TRANSITIONS: Record<TransactionStatus, TransactionStatus[]> = {
  pending_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['transport_planning', 'cancelled', 'disputed'],
  transport_planning: ['pickup_scheduled', 'cancelled', 'disputed'],
  pickup_scheduled: ['picked_up', 'cancelled', 'disputed'],
  picked_up: ['in_transit', 'disputed'],
  in_transit: ['delivered', 'disputed'],
  delivered: ['verification_pending', 'disputed'],
  verification_pending: ['settlement_pending', 'disputed'],
  settlement_pending: ['completed', 'disputed'],
  completed: [],
  cancelled: [],
  disputed: ['verification_pending', 'settlement_pending', 'cancelled'],
};

export const TRANSPORT_TRANSITIONS: Record<TransportStatus, TransportStatus[]> = {
  planning: ['scheduled', 'cancelled'],
  scheduled: ['pickup_in_progress', 'delayed', 'cancelled'],
  pickup_in_progress: ['picked_up', 'delayed', 'cancelled'],
  picked_up: ['in_transit', 'delayed'],
  in_transit: ['delivered', 'delayed'],
  delayed: ['scheduled', 'pickup_in_progress', 'in_transit', 'delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionListing(
  from: ListingStatus,
  to: ListingStatus,
  role: UserRole
): boolean {
  if (!LISTING_TRANSITIONS[from].includes(to)) {
    return false;
  }
  if (role === 'admin') {
    return true;
  }
  if (role === 'seller') {
    return (
      (from === 'draft' && to === 'submitted') ||
      (from === 'changes_requested' && to === 'submitted') ||
      to === 'closed'
    );
  }
  return false;
}

export function canTransitionOffer(
  from: OfferStatus,
  to: OfferStatus,
  role: UserRole,
  expiresAtIso?: string
): boolean {
  if (!OFFER_TRANSITIONS[from].includes(to)) {
    return false;
  }
  if (to === 'accepted' && expiresAtIso && new Date(expiresAtIso).getTime() <= Date.now()) {
    return false;
  }
  if (role === 'admin') {
    return true;
  }
  if (role === 'buyer') {
    return to === 'withdrawn' || to === 'countered' || to === 'accepted' || to === 'rejected';
  }
  if (role === 'seller') {
    return to === 'accepted' || to === 'rejected' || to === 'countered';
  }
  return false;
}

export function canTransitionTransport(
  from: TransportStatus,
  to: TransportStatus,
  role: UserRole
): boolean {
  if (role !== 'admin' && role !== 'operations') {
    return false;
  }
  return TRANSPORT_TRANSITIONS[from].includes(to);
}

export function canTransitionTransaction(
  from: TransactionStatus,
  to: TransactionStatus,
  role: UserRole
): boolean {
  if (!TRANSACTION_TRANSITIONS[from].includes(to)) {
    return false;
  }
  if (role === 'admin') {
    return true;
  }
  if (role === 'operations') {
    return (
      to === 'transport_planning' ||
      to === 'pickup_scheduled' ||
      to === 'picked_up' ||
      to === 'in_transit' ||
      to === 'delivered' ||
      to === 'verification_pending'
    );
  }
  return false;
}
