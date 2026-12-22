import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  OsmLocationPreview,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  adminUpdateTransportCoordinates,
  confirmDelivery,
  listTransactionsOverview,
  recordWeighment,
  type TransactionOverviewItem,
  transitionEntityStatus,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canTransitionTransport, TRANSPORT_TRANSITIONS } from '@/lib/transitions/stateMachine';
import type { TransportStatus } from '@/types/domain';

export default function AdminTransportScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveJobs, setLiveJobs] = useState<TransactionOverviewItem[]>([]);
  const [pickupWindow, setPickupWindow] = useState('');
  const [vehicleNote, setVehicleNote] = useState('');
  const [arrangementNote, setArrangementNote] = useState('');
  const [weighmentInput, setWeighmentInput] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [coordsInput, setCoordsInput] = useState('');
  const [proofPhoto, setProofPhoto] = useState<{
    uri: string;
    mimeType: string;
    fileName: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadJobs = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const list = await listTransactionsOverview();
    setLiveJobs(list);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listTransactionsOverview()
      .then((list) => {
        if (active) setLiveJobs(list);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load transport jobs.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const jobs: TransactionOverviewItem[] = isDevPreview ? DEV_TRANSACTIONS : liveJobs;

  const pickProofPhoto = async () => {
    setErrorMsg(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setErrorMsg('Photo library permission is required to attach weighment/delivery proof.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: false,
    });
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      setProofPhoto({
        uri: asset.uri,
        mimeType: asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        fileName: asset.fileName ?? `proof_${Date.now()}.jpg`,
      });
    }
  };

  const handleUpdateTransport = async (
    jobId: string | null | undefined,
    current: TransportStatus | undefined,
    next: TransportStatus
  ) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!current || !canTransitionTransport(current, next, 'operations')) {
      setErrorMsg(`Invalid transport transition from "${current ?? 'none'}" to "${next}".`);
      return;
    }
    if (!isConfigured || !jobId) {
      setErrorMsg(
        `Transport update (${current} -> ${next}) validated locally, pending connected transport job.`
      );
      return;
    }
    setBusyId(jobId);
    try {
      await transitionEntityStatus({
        entityType: 'transport',
        entityId: jobId,
        targetStatus: next,
        reason: arrangementNote.trim() || `Operations updated transport to ${next}`,
        metadata: {
          planned_pickup_window: pickupWindow.trim(),
          internal_vehicle_arrangement: vehicleNote.trim(),
        },
      });
      await reloadJobs();
      setSuccessMsg(`Transport status updated to ${next}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transport status update failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRecordWeighment = async (txn: TransactionOverviewItem) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const parsedWeight = Number(weighmentInput);
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
      setErrorMsg('Enter a valid positive net weight before recording weighment.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Recording weighment requires connected Supabase RPC.');
      return;
    }
    setBusyId(txn.id);
    try {
      await recordWeighment({
        transactionId: txn.id,
        netWeight: parsedWeight,
        unit: txn.unit,
        sourceType: 'loading_weighbridge',
        notes: arrangementNote.trim() || undefined,
        evidenceFile: proofPhoto ?? undefined,
      });
      setWeighmentInput('');
      setProofPhoto(null);
      await reloadJobs();
      setSuccessMsg(`Weighment ${parsedWeight} ${txn.unit} recorded for ${txn.referenceCode}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record weighment.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelivery = async (txn: TransactionOverviewItem) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!receiverName.trim()) {
      setErrorMsg('Enter the authorized receiver name at destination before confirming delivery.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Confirming delivery requires connected Supabase RPC.');
      return;
    }
    setBusyId(txn.id);
    try {
      await confirmDelivery({
        transactionId: txn.id,
        receiverName: receiverName.trim(),
        conditionNotes: arrangementNote.trim() || undefined,
        evidenceFile: proofPhoto ?? undefined,
      });
      setReceiverName('');
      setProofPhoto(null);
      await reloadJobs();
      setSuccessMsg(`Delivery confirmed for ${txn.referenceCode}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to confirm delivery.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveCoords = async (jobId: string | null | undefined) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!isConfigured || !jobId) return;
    const parts = coordsInput.split(',').map((s) => Number(s.trim()));
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      setErrorMsg('Enter 4 comma-separated coordinates: pickupLat,pickupLng,deliveryLat,deliveryLng');
      return;
    }
    setBusyId(jobId);
    try {
      await adminUpdateTransportCoordinates({
        transportJobId: jobId,
        pickupLat: parts[0],
        pickupLng: parts[1],
        deliveryLat: parts[2],
        deliveryLng: parts[3],
      });
      await reloadJobs();
      setSuccessMsg('OpenStreetMap facility coordinates saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update coordinates.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="SCRAPIO-Coordinated Transport Operations"
        subtitle="Internal operations workflow only — no public driver marketplace or fleet-ownership assumption.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
        <Input
          label="Planned Pickup Window (Optional)"
          value={pickupWindow}
          onChangeText={setPickupWindow}
          placeholder="e.g. 2026-12-24 10:00 IST"
        />
        <Input
          label="Internal Vehicle Arrangement Ref (Optional)"
          value={vehicleNote}
          onChangeText={setVehicleNote}
          placeholder="Internal dispatch reference (never public marketplace)"
        />
        <Input
          label="Delay / Exception / Condition Note"
          value={arrangementNote}
          onChangeText={setArrangementNote}
          placeholder="Loading dock note, delay reason, or delivery condition"
        />
        <Input
          label="Weighment Net Weight"
          value={weighmentInput}
          onChangeText={setWeighmentInput}
          keyboardType="decimal-pad"
          placeholder="Measured net weight from weighbridge slip"
        />
        <Input
          label="Receiver Name (For Delivery Confirmation)"
          value={receiverName}
          onChangeText={setReceiverName}
          placeholder="Authorized buyer plant receiver"
        />
        <Input
          label="Facility Coordinates (pickupLat,pickupLng,deliveryLat,deliveryLng)"
          value={coordsInput}
          onChangeText={setCoordsInput}
          placeholder="22.3039,70.8022,22.9126,72.4418"
        />
        <Button
          label={proofPhoto ? `Proof Attached: ${proofPhoto.fileName}` : 'Attach Weighment / Delivery Proof'}
          variant="outline"
          onPress={() => void pickProofPhoto()}
        />
      </Card>

      {jobs.length === 0 ? (
        <EmptyState
          title="No transport jobs scheduled"
          description="Confirmed transactions awaiting SCRAPIO transport coordination appear here."
        />
      ) : (
        jobs.map((job) => {
          const currentTransport = job.transportStatus ?? 'planning';
          const allowedNext = TRANSPORT_TRANSITIONS[currentTransport] ?? [];
          return (
            <Card key={job.id} title={job.referenceCode} subtitle={job.materialSummary}>
              <View style={styles.row}>
                <StatusBadge label={job.status} />
                <StatusBadge label={`transport:${currentTransport}`} />
              </View>
              <Text style={styles.line}>
                Planned Pickup: {job.plannedPickupWindow ?? 'Pending'}
              </Text>
              <Text style={styles.line}>
                Route: {job.sellerLabel} → {job.buyerLabel}
              </Text>
              <Text style={styles.line}>
                Weighment: {job.weighmentNetWeight ? `${job.weighmentNetWeight} ${job.weighmentUnit ?? job.unit}` : 'Pending'}
              </Text>

              <OsmLocationPreview
                contactDisclosed={job.contactDisclosed}
                pickupLat={job.pickupLat}
                pickupLng={job.pickupLng}
                deliveryLat={job.deliveryLat}
                deliveryLng={job.deliveryLng}
              />

              <View style={styles.btnGrid}>
                {allowedNext.slice(0, 3).map((nextStatus) => (
                  <Button
                    key={nextStatus}
                    label={`Set ${nextStatus.replace(/_/g, ' ')}`}
                    variant={nextStatus === 'delayed' ? 'outline' : 'secondary'}
                    loading={busyId === job.transportJobId}
                    onPress={() =>
                      void handleUpdateTransport(job.transportJobId, currentTransport, nextStatus)
                    }
                  />
                ))}
                {isConfigured && (
                  <>
                    <Button
                      label="Record Weighment"
                      variant="outline"
                      loading={busyId === job.id}
                      onPress={() => void handleRecordWeighment(job)}
                    />
                    <Button
                      label="Confirm Delivery"
                      variant="outline"
                      loading={busyId === job.id}
                      onPress={() => void handleConfirmDelivery(job)}
                    />
                    <Button
                      label="Save OSM Coordinates"
                      variant="outline"
                      loading={busyId === job.transportJobId}
                      onPress={() => void handleSaveCoords(job.transportJobId)}
                    />
                  </>
                )}
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  line: { fontSize: 13, color: Palette.steel700 },
  btnGrid: { gap: Spacing.xs, marginTop: Spacing.xs },
});
