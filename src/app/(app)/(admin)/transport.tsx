import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Input, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canTransitionTransport } from '@/lib/transitions/stateMachine';
import type { TransportStatus } from '@/types/domain';

export default function AdminTransportScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [arrangementNote, setArrangementNote] = useState('');
  const [weighmentInput, setWeighmentInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const jobs = isDevPreview ? DEV_TRANSACTIONS : [];

  const handleUpdateTransport = (current: TransportStatus | undefined, next: TransportStatus) => {
    setErrorMsg(null);
    if (!current || !canTransitionTransport(current, next, 'operations')) {
      setErrorMsg(`Invalid transport transition from "${current ?? 'none'}" to "${next}".`);
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        `Transport update (${current} -> ${next}) validated locally, pending Phase 2/7 RPC.`
      );
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="SCRAPIO-Coordinated Transport Operations"
        subtitle="Internal operations workflow only — no public driver marketplace or fleet-ownership assumption.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        <Input
          label="Internal Transport Arrangement / Delay Note"
          value={arrangementNote}
          onChangeText={setArrangementNote}
          placeholder="Vehicle arrangement reference, loading dock note, or delay reason"
        />
        <Input
          label="Weighment Net Weight (Optional)"
          value={weighmentInput}
          onChangeText={setWeighmentInput}
          keyboardType="decimal-pad"
          placeholder="Measured net weight from weighbridge slip"
        />
      </Card>

      {jobs.length === 0 ? (
        <EmptyState
          title="No transport jobs scheduled"
          description="Confirmed transactions awaiting SCRAPIO transport coordination appear here."
        />
      ) : (
        jobs.map((job) => (
          <Card key={job.id} title={job.referenceCode} subtitle={job.materialSummary}>
            <View style={styles.row}>
              <StatusBadge label={job.transportStatus ?? 'planning'} />
            </View>
            <Text style={styles.line}>
              Planned Pickup: {job.plannedPickupWindow ?? 'Pending'}
            </Text>
            <Text style={styles.line}>
              Route: {job.sellerLabel} → {job.buyerLabel}
            </Text>
            <View style={styles.btnRow}>
              <Button
                label="Mark Scheduled"
                variant="secondary"
                style={styles.flexBtn}
                onPress={() => handleUpdateTransport(job.transportStatus, 'scheduled')}
              />
              <Button
                label="Mark Delayed"
                variant="outline"
                style={styles.flexBtn}
                onPress={() => handleUpdateTransport(job.transportStatus, 'delayed')}
              />
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, color: Palette.steel700 },
  btnRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  flexBtn: { flex: 1 },
});
