import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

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
  acceptBusinessInvitation,
  createBusinessInvitation,
  listBusinessInvitations,
  requestAccountDeletion,
  revokeBusinessInvitation,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_INVITATIONS } from '@/lib/dev/sampleData';
import type { BusinessInvitation } from '@/types/domain';

export default function TeamAndClosureScreen() {
  const { business, isConfigured, isDevPreview, refreshAuthContext } = useAuth();
  const [inviteEmail, setInviteEmail] = useState('');
  const [acceptToken, setAcceptToken] = useState('');
  const businessId = business?.id;
  const [liveInvitations, setLiveInvitations] = useState<BusinessInvitation[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deletionReason, setDeletionReason] = useState('');
  const [busy, setBusy] = useState(false);

  const invitations = isDevPreview ? DEV_INVITATIONS : liveInvitations;

  const loadInvitations = useCallback(async () => {
    if (isDevPreview || !isConfigured || !businessId) return;
    const list = await listBusinessInvitations(businessId);
    setLiveInvitations(list);
  }, [businessId, isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured || !businessId) return;
    let active = true;
    listBusinessInvitations(businessId)
      .then((list) => {
        if (active) setLiveInvitations(list);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not load invitations.');
        }
      });
    return () => {
      active = false;
    };
  }, [businessId, isConfigured, isDevPreview]);

  const handleInvite = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const parsed = z.string().trim().email('Enter a valid teammate email.').safeParse(inviteEmail);
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? 'Invalid email');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Team invitations require Supabase backend (business_invitations) and configured connection.'
      );
      return;
    }
    if (!business?.id) {
      setErrorMsg('No active business found.');
      return;
    }

    setBusy(true);
    try {
      const res = await createBusinessInvitation({
        businessId: business.id,
        invitedEmail: parsed.data,
      });
      setInviteEmail('');
      await loadInvitations();
      setSuccessMsg(
        `Single-use invite created (expires ${res.expires_at.slice(0, 10)}). Share token securely with teammate: ${res.token}`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not create invitation.');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!acceptToken.trim()) {
      setErrorMsg('Paste a valid invitation token.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Supabase backend is not configured.');
      return;
    }
    setBusy(true);
    try {
      await acceptBusinessInvitation(acceptToken);
      setAcceptToken('');
      await refreshAuthContext();
      setSuccessMsg('Invitation accepted. Your business workspace membership is now active.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not accept invitation.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (invitationId: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!isConfigured) return;
    try {
      await revokeBusinessInvitation(invitationId);
      await loadInvitations();
      setSuccessMsg('Invitation revoked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not revoke invitation.');
    }
  };

  const handleDeletionRequest = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!deletionReason.trim()) {
      setErrorMsg('Enter a brief reason before submitting an account deletion request.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Deletion requests require connected Supabase backend audit logging.');
      return;
    }
    setBusy(true);
    try {
      await requestAccountDeletion({ businessId: business?.id ?? null, reason: deletionReason });
      setDeletionReason('');
      setSuccessMsg(
        'Deletion request logged for compliance review. Transaction, tax, and audit records are retained per statutory rules.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit deletion request.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Invite Team Member"
        subtitle="Time-limited, single-use email invitations with least-privilege business roles.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
        <Input
          label="Teammate Work Email"
          value={inviteEmail}
          onChangeText={setInviteEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="dispatch@factory.com"
        />
        <Button label="Send Invitation" loading={busy} onPress={handleInvite} />
      </Card>

      <Card title="Join via Invitation Token">
        <Input
          label="Single-Use Invitation Token"
          value={acceptToken}
          onChangeText={setAcceptToken}
          autoCapitalize="none"
          placeholder="Paste token issued to your work email"
        />
        <Button label="Accept Invitation" variant="outline" loading={busy} onPress={handleAcceptInvite} />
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
              <View style={styles.rightCol}>
                <StatusBadge label={inv.status} />
                {inv.status === 'pending' && isConfigured && (
                  <Button
                    label="Revoke"
                    variant="outline"
                    onPress={() => void handleRevoke(inv.id)}
                  />
                )}
              </View>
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
          loading={busy}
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
  rightCol: { gap: Spacing.xs, alignItems: 'flex-end' },
  emailText: { fontSize: 14, fontWeight: '600', color: Palette.steel900 },
  metaText: { fontSize: 12, color: Palette.steel500 },
});
