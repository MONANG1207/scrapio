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
  type BuyerRequirementRecord,
  createBuyerRequirement,
  listBuyerRequirements,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';

export default function BuyerRequirementsScreen() {
  const { business, isConfigured, isDevPreview } = useAuth();
  const businessId = business?.id;

  const [material, setMaterial] = useState('');
  const [monthlyQty, setMonthlyQty] = useState('');
  const [region, setRegion] = useState('');
  const [requirements, setRequirements] = useState<BuyerRequirementRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const reloadRequirements = useCallback(async () => {
    if (isDevPreview || !isConfigured || !businessId) return;
    const list = await listBuyerRequirements(businessId);
    setRequirements(list);
  }, [businessId, isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured || !businessId) return;
    let active = true;
    listBuyerRequirements(businessId)
      .then((list) => {
        if (active) setRequirements(list);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load requirements.');
        }
      });
    return () => {
      active = false;
    };
  }, [businessId, isConfigured, isDevPreview]);

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!material.trim() || !monthlyQty.trim()) {
      setErrorMsg('Specify required material and estimated quantity.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Cannot save purchasing requirement: Supabase backend (buyer_requirements) is not connected yet.'
      );
      return;
    }
    if (!businessId) {
      setErrorMsg('Complete your industrial buyer profile first.');
      return;
    }

    setSaving(true);
    try {
      await createBuyerRequirement({
        buyerBusinessId: businessId,
        materialNotes: material.trim(),
        estimatedQuantity: monthlyQty.trim(),
        preferredRegions: region.trim(),
      });
      setMaterial('');
      setMonthlyQty('');
      setRegion('');
      await reloadRequirements();
      setSuccessMsg('Purchasing requirement saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save requirement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Material Purchasing Requirements"
        subtitle="Helps SCRAPIO operations match your plant with eligible industrial scrap lots.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
        <Input
          label="Target Material & Grade"
          value={material}
          onChangeText={setMaterial}
          placeholder="e.g. CRCA Offcuts / 6063 Aluminium"
        />
        <Input
          label="Estimated Requirement (with Unit)"
          value={monthlyQty}
          onChangeText={setMonthlyQty}
          placeholder="e.g. 20 MT / month"
        />
        <Input
          label="Preferred Sourcing Regions"
          value={region}
          onChangeText={setRegion}
          placeholder="e.g. Gujarat / Western Industrial Belt"
        />
        <Text style={styles.note}>
          Requirements do not disclose private contact details externally.
        </Text>
        <Button
          label="Save Purchasing Requirement"
          loading={saving}
          onPress={() => void handleSave()}
        />
      </Card>

      <Card title="Saved Requirements">
        {requirements.length === 0 ? (
          <EmptyState
            title="No saved requirements"
            description="Your plant's active industrial sourcing requirements appear here."
          />
        ) : (
          requirements.map((req) => (
            <View key={req.id} style={styles.item}>
              <StatusBadge label={req.status} />
              <Text style={styles.title}>{req.materialNotes}</Text>
              <Text style={styles.meta}>
                Qty: {req.estimatedQuantity} • Region: {req.preferredRegions || 'Any'}
              </Text>
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { fontSize: 12, color: Palette.steel500 },
  item: {
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: 4,
  },
  title: { fontSize: 14, fontWeight: '700', color: Palette.steel900 },
  meta: { fontSize: 12, color: Palette.steel500 },
});
