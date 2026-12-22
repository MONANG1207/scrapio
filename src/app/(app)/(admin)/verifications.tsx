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
  adminDecideBusinessVerification,
  type AdminBusinessQueueItem,
  listBusinessesForAdmin,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_BUSINESSES } from '@/lib/dev/sampleData';

export default function AdminVerificationsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [auditNote, setAuditNote] = useState('');
  const [liveBusinesses, setLiveBusinesses] = useState<AdminBusinessQueueItem[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const businesses: AdminBusinessQueueItem[] = isDevPreview
    ? [
        { ...DEV_BUSINESSES.seller, createdAt: '2026-12-20T00:00:00Z' },
        { ...DEV_BUSINESSES.buyer, createdAt: '2026-12-20T00:00:00Z' },
      ]
    : liveBusinesses;

  const loadQueue = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const items = await listBusinessesForAdmin();
    setLiveBusinesses(items);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listBusinessesForAdmin()
      .then((items) => {
        if (active) setLiveBusinesses(items);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load businesses queue.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const handleDecision = async (
    businessId: string,
    action: 'approved' | 'rejected' | 'more_information_required' | 'suspended'
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!auditNote.trim()) {
      setErrorMsg('Enter an audit reason before approving, rejecting, or suspending a business.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        `Decision "${action}" for ${businessId} requires connected Supabase admin RPC + audit_logs.`
      );
      return;
    }

    setBusyId(businessId);
    try {
      await adminDecideBusinessVerification({
        businessId,
        targetStatus: action,
        reason: auditNote,
      });
      setAuditNote('');
      await loadQueue();
      setSuccessMsg(`Business verification updated to ${action} and recorded in audit_logs.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification decision failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Business Verification Queue"
        subtitle="Only SCRAPIO admins can approve, reject, suspend, or request additional documents.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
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
                loading={busyId === biz.id}
                onPress={() => void handleDecision(biz.id, 'approved')}
              />
              <Button
                label="Request Info"
                variant="outline"
                style={styles.flexBtn}
                loading={busyId === biz.id}
                onPress={() => void handleDecision(biz.id, 'more_information_required')}
              />
              <Button
                label="Reject"
                variant="danger"
                style={styles.flexBtn}
                loading={busyId === biz.id}
                onPress={() => void handleDecision(biz.id, 'rejected')}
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
