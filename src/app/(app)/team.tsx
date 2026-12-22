import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { Button, Card, EmptyState, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_INVITATIONS } from '@/lib/dev/sampleData';

export default function TeamAndClosureScreen() {
  const { isConfigured, isDevPreview } = useAuth();
  const [inviteEmail, setInviteEmail] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletionReason, setDeletionReason] = useState('');

  const invitations = isDevPreview ? DEV_INVITATIONS : [];

  const handleInvite = () => {
    setErrorMsg(null);
    const parsed = z.string().trim().email('Enter a valid teammate email.').safeParse(inviteEmail);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid email');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Team invitations require Supabase backend (business_invitations) and configured email delivery.'
      );
      return;
    }
    setErrorMsg('Invitation service will be wired in Phase 2/3.');
  };

  const handleDeletionRequest = () => {
    if (!deletionReason.trim()) {
      setErrorMsg('Enter a brief reason before submitting an account deletion request.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Deletion requests require re-authentication and backend audit logging (Phase 2/3).'
      );
      return;
    }
    setErrorMsg('Deletion request workflow will be wired in Phase 2/3.');
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Invite Team Member"
        subtitle="Time-limited, single-use email invitations with least-privilege business roles.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        <Input
          label="Teammate Work Email"
          value={inviteEmail}
          onChangeText={setInviteEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="dispatch@factory.com"
        />
        <Button label="Send Invitation" onPress={handleInvite} />
      </Card>

      <Card title="Pending & Recent Invitations">
        {invitations.length === 0 ? (
          <EmptyState
            title="No invitations"
            description="Invited business members and their expiration status appear here."
          />
        ) : (
          invitations.map((inv) => (
            <View key={inv.id} style={styles.inviteRow}>
              <View style={styles.inviteInfo}>
                <Text style={styles.emailText}>{inv.email}</Text>
                <Text style={styles.metaText}>
                  Role: {inv.role} • Expires: {inv.expiresAt.slice(0, 10)}
                </Text>
              </View>
              <StatusBadge label={inv.status} />
            </View>
          ))
        )}
      </Card>

      <Card
        title="Account Deletion & Business Closure"
        subtitle="Transaction, invoice, tax, and audit records are retained per statutory rules rather than immediately hard-deleted.">
        <Input
          label="Closure / Deletion Reason"
          value={deletionReason}
          onChangeText={setDeletionReason}
          placeholder="Optional details for compliance review"
        />
        <Button
          label="Request Account Deletion"
          variant="danger"
          onPress={handleDeletionRequest}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  inviteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Palette.steel200,
  },
  inviteInfo: { gap: 2, flex: 1, paddingRight: Spacing.sm },
  emailText: { fontSize: 14, fontWeight: '600', color: Palette.steel900 },
  metaText: { fontSize: 12, color: Palette.steel500 },
});
