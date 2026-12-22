import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  listActiveCategories,
  listAdminModerationListings,
  transitionEntityStatus,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_CATEGORIES, DEV_LISTINGS } from '@/lib/dev/sampleData';
import { canTransitionListing } from '@/lib/transitions/stateMachine';
import type { ListingStatus, ScrapCategory, ScrapListing } from '@/types/domain';

export default function AdminListingReviewScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveCategories, setLiveCategories] = useState<ScrapCategory[]>([]);
  const [liveListings, setLiveListings] = useState<ScrapListing[]>([]);
  const [moderationNote, setModerationNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadQueue = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const [cats, items] = await Promise.all([
      listActiveCategories(),
      listAdminModerationListings(),
    ]);
    setLiveCategories(cats);
    setLiveListings(items);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    Promise.all([listActiveCategories(), listAdminModerationListings()])
      .then(([cats, items]) => {
        if (!active) return;
        setLiveCategories(cats);
        setLiveListings(items);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load moderation queue.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const listings = isDevPreview ? DEV_LISTINGS : liveListings;
  const categories = isDevPreview ? DEV_CATEGORIES : liveCategories;

  const handleModerate = async (
    listingId: string,
    currentStatus: ListingStatus,
    target: ListingStatus
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!canTransitionListing(currentStatus, target, 'admin')) {
      setErrorMsg(`Invalid transition from ${currentStatus} to ${target}.`);
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        `Moderation transition (${currentStatus} -> ${target}) validated locally, pending Supabase connection.`
      );
      return;
    }

    setBusyId(listingId);
    try {
      await transitionEntityStatus({
        entityType: 'listing',
        entityId: listingId,
        targetStatus: target,
        reason: moderationNote.trim() || `Admin transitioned listing to ${target}`,
      });
      await reloadQueue();
      setSuccessMsg(`Listing updated to ${target}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Moderation failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen keyboardAware>
      {errorMsg && <ErrorBanner message={errorMsg} />}
      {successMsg && <SuccessBanner message={successMsg} />}

      <Card title="Admin-Managed Scrap Categories">
        {categories.length === 0 ? (
          <Text style={styles.meta}>No active categories loaded.</Text>
        ) : (
          categories.map((c) => (
            <Text key={c.id} style={styles.catLine}>
              • {c.code}: {c.name}
            </Text>
          ))
        )}
      </Card>

      <Card title="Moderation Note (Audit Trail)">
        <Input
          label="Moderator Reason / Feedback"
          value={moderationNote}
          onChangeText={setModerationNote}
          placeholder="Optional note for approval or required feedback for edits/rejection"
        />
      </Card>

      {listings.length === 0 ? (
        <EmptyState
          title="No listings in moderation queue"
          description="Submitted industrial scrap listings awaiting review appear here."
        />
      ) : (
        listings.map((item) => (
          <Card key={item.id} title={item.title} subtitle={item.categoryName}>
            <StatusBadge label={item.status} />
            <Text style={styles.meta}>
              {item.originalQuantity} {item.unit} • {item.broadLocation}
            </Text>
            <View style={styles.btnRow}>
              {item.status === 'submitted' && (
                <Button
                  label="Start Review"
                  variant="outline"
                  style={styles.flexBtn}
                  loading={busyId === item.id}
                  onPress={() => void handleModerate(item.id, item.status, 'under_review')}
                />
              )}
              {item.status === 'under_review' && (
                <>
                  <Button
                    label="Approve"
                    variant="secondary"
                    style={styles.flexBtn}
                    loading={busyId === item.id}
                    onPress={() => void handleModerate(item.id, item.status, 'approved')}
                  />
                  <Button
                    label="Request Edits"
                    variant="outline"
                    style={styles.flexBtn}
                    loading={busyId === item.id}
                    onPress={() => void handleModerate(item.id, item.status, 'changes_requested')}
                  />
                  <Button
                    label="Reject"
                    variant="danger"
                    style={styles.flexBtn}
                    loading={busyId === item.id}
                    onPress={() => void handleModerate(item.id, item.status, 'rejected')}
                  />
                </>
              )}
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  meta: { fontSize: 12, color: Palette.steel500 },
  catLine: { fontSize: 13, color: Palette.steel700 },
  btnRow: { flexDirection: 'row', gap: Spacing.xs, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
