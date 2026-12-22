import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  ErrorBanner,
  Input,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { upsertBusinessProfile } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { businessProfileSchema } from '@/lib/validation/schemas';
import type { BusinessProfile } from '@/types/domain';

const BUSINESS_TYPES: { value: BusinessProfile['businessType']; label: string }[] = [
  { value: 'factory', label: 'Factory' },
  { value: 'manufacturer', label: 'Manufacturer' },
  { value: 'recycler', label: 'Recycler' },
  { value: 'processor', label: 'Processor' },
  { value: 'industrial_buyer', label: 'Industrial Buyer' },
];

export default function BusinessProfileScreen() {
  const { business, verificationStatus, isConfigured, refreshAuthContext } = useAuth();

  const [displayName, setDisplayName] = useState(business?.displayName ?? '');
  const [legalName, setLegalName] = useState(business?.legalName ?? '');
  const [businessType, setBusinessType] = useState<BusinessProfile['businessType']>(
    business?.businessType ?? 'factory'
  );
  const [city, setCity] = useState(business?.city ?? '');
  const [stateName, setStateName] = useState(business?.state ?? '');
  const [exactAddress, setExactAddress] = useState(business?.billingAddress ?? '');
  const [contactPhone, setContactPhone] = useState('');
  const [gstin, setGstin] = useState(business?.gstin ?? '');
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaveError(null);
    setSaveSuccess(null);
    const parsed = businessProfileSchema.safeParse({
      displayName,
      legalName,
      businessType,
      city,
      state: stateName,
      gstin,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        displayName: flat.displayName?.[0],
        legalName: flat.legalName?.[0],
        city: flat.city?.[0],
        state: flat.state?.[0],
        gstin: flat.gstin?.[0],
      });
      return;
    }
    setErrors({});
    if (!isConfigured) {
      setSaveError(
        'Cannot persist business profile yet: Supabase backend is not connected (.env missing).'
      );
      return;
    }

    setSaving(true);
    try {
      await upsertBusinessProfile({
        displayName: parsed.data.displayName,
        legalName: parsed.data.legalName,
        businessType: parsed.data.businessType,
        city: parsed.data.city,
        state: parsed.data.state,
        exactAddress,
        primaryContactPhone: contactPhone,
        gstin: parsed.data.gstin,
      });
      await refreshAuthContext();
      setSaveSuccess('Business profile saved to Supabase.');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save business profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card title="Verification Status">
        <View style={styles.row}>
          <Text style={styles.label}>Current State:</Text>
          <StatusBadge label={verificationStatus} />
        </View>
        <Text style={styles.helper}>
          A user login is separate from business approval. Restricted marketplace actions
          unlock only after SCRAPIO admin approval.
        </Text>
      </Card>

      <Card title="Industrial Business Profile">
        {saveError && <ErrorBanner message={saveError} />}
        {saveSuccess && <SuccessBanner message={saveSuccess} />}

        <View style={styles.typeGroup}>
          <Text style={styles.label}>Industrial Entity Type</Text>
          <View style={styles.chipRow}>
            {BUSINESS_TYPES.map((bt) => {
              const active = businessType === bt.value;
              return (
                <Pressable
                  key={bt.value}
                  onPress={() => setBusinessType(bt.value)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{bt.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label="Business Display Name"
          value={displayName}
          onChangeText={setDisplayName}
          error={errors.displayName}
        />
        <Input
          label="Registered Legal Name"
          value={legalName}
          onChangeText={setLegalName}
          error={errors.legalName}
        />
        <Input label="City" value={city} onChangeText={setCity} error={errors.city} />
        <Input
          label="State"
          value={stateName}
          onChangeText={setStateName}
          error={errors.state}
        />
        <Input
          label="Facility / Yard Address (Masked Pre-Confirmation)"
          value={exactAddress}
          onChangeText={setExactAddress}
          multiline
          numberOfLines={2}
        />
        <Input
          label="Authorized Operations Phone (Masked Pre-Confirmation)"
          value={contactPhone}
          onChangeText={setContactPhone}
          keyboardType="phone-pad"
          placeholder="+91 98XXXXXXXX"
        />
        <Input
          label="GSTIN (Optional until tax review)"
          value={gstin}
          onChangeText={(v) => setGstin(v.toUpperCase())}
          autoCapitalize="characters"
          maxLength={15}
          error={errors.gstin}
        />
        <Button label="Save Business Profile" loading={saving} onPress={handleSave} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  typeGroup: { gap: Spacing.xs },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
  },
  chipActive: { backgroundColor: Palette.brandPrimary, borderColor: Palette.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '600', color: Palette.steel700 },
  chipTextActive: { color: '#FFFFFF' },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  helper: { fontSize: 12, lineHeight: 18, color: Palette.steel500 },
});
