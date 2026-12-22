import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_CATEGORIES, DEV_LISTINGS } from '@/lib/dev/sampleData';
import { canTransitionListing } from '@/lib/transitions/stateMachine';
import type { ListingStatus } from '@/types/domain';

export default function AdminListingReviewScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const listings = isDevPreview ? DEV_LISTINGS : [];
  const categories = isDevPreview ? DEV_CATEGORIES : [];

  const handleModerate = (currentStatus: ListingStatus, target: ListingStatus) => {
    setErrorMsg(null);
    if (!canTransitionListing(currentStatus, target, 'admin')) {
      setErrorMsg(`Invalid transition from ${currentStatus} to ${target}.`);
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        `Moderation transition (${currentStatus} -> ${target}) validated locally, pending Phase 2 RPC.`
      );
    }
  };

  return (
    <Screen>
      {errorMsg && <ErrorBanner message={errorMsg} />}

      <Card title="Admin-Managed Scrap Categories">
        {categories.length === 0 ? (
          <Text style={styles.meta}>Categories load from scrap_categories in Phase 2.</Text>
        ) : (
          categories.map((c) => (
            <Text key={c.id} style={styles.catLine}>
              • {c.code}: {c.name}
            </Text>
          ))
        )}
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
              <Button
                label="Approve"
                variant="secondary"
                style={styles.flexBtn}
                onPress={() => handleModerate(item.status, 'approved')}
              />
              <Button
                label="Request Edits"
                variant="outline"
                style={styles.flexBtn}
                onPress={() => handleModerate(item.status, 'changes_requested')}
              />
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
  btnRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
