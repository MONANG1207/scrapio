import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_BUSINESSES } from '@/lib/dev/sampleData';

export default function AdminVerificationsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [auditNote, setAuditNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const businesses = isDevPreview ? [DEV_BUSINESSES.seller, DEV_BUSINESSES.buyer] : [];

  const handleDecision = (businessId: string, action: string) => {
    setErrorMsg(null);
    if (!auditNote.trim()) {
      setErrorMsg('Enter an audit reason before approving, rejecting, or suspending a business.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        `Decision "${action}" for ${businessId} requires server-side admin RPC + audit_logs (Phase 2/3).`
      );
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Business Verification Queue"
        subtitle="Only SCRAPIO admins can approve, reject, suspend, or request additional documents.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        <Input
          label="Audit Reason / Reviewer Note"
          value={auditNote}
          onChangeText={setAuditNote}
          placeholder="Required for audit_logs on status changes"
        />
      </Card>

      {businesses.length === 0 ? (
        <EmptyState
          title="No pending business verifications"
          description="Submitted seller and buyer KYC profiles appear here once Supabase is connected."
        />
      ) : (
        businesses.map((biz) => (
          <Card key={biz.id} title={biz.displayName} subtitle={biz.legalName}>
            <StatusBadge label={biz.verificationStatus} />
            <Text style={styles.meta}>
              Type: {biz.businessType} • {biz.city}, {biz.state}
            </Text>
            <Text style={styles.meta}>GSTIN: {biz.gstin ?? 'Not provided'}</Text>
            <View style={styles.btnRow}>
              <Button
                label="Approve"
                variant="secondary"
                style={styles.flexBtn}
                onPress={() => handleDecision(biz.id, 'approved')}
              />
              <Button
                label="Request Info"
                variant="outline"
                style={styles.flexBtn}
                onPress={() => handleDecision(biz.id, 'more_information_required')}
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
  btnRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
