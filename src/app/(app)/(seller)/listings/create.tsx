import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, ErrorBanner, Input, Screen } from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_CATEGORIES } from '@/lib/dev/sampleData';
import { createListingSchema } from '@/lib/validation/schemas';

const UNITS: ('MT' | 'kg' | 'lot')[] = ['MT', 'kg', 'lot'];

export default function CreateListingScreen() {
  const { isConfigured } = useAuth();

  const [categoryId, setCategoryId] = useState(DEV_CATEGORIES[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [gradeOrCondition, setGradeOrCondition] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'MT' | 'kg' | 'lot'>('MT');
  const [broadLocation, setBroadLocation] = useState('');
  const [availabilityWindow, setAvailabilityWindow] = useState('');
  const [description, setDescription] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const pickPhoto = async () => {
    setSubmitError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setSubmitError('Photo library permission is required to attach material photos.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (!result.canceled && result.assets.length > 0) {
      setPhotoUris((prev) => [
        ...prev,
        ...result.assets.map((a) => a.uri).slice(0, 5 - prev.length),
      ]);
    }
  };

  const handleSubmit = () => {
    setSubmitError(null);
    const parsed = createListingSchema.safeParse({
      categoryId,
      title,
      gradeOrCondition,
      quantity,
      unit,
      broadLocation,
      availabilityWindow,
      description,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setErrors({
        categoryId: flat.categoryId?.[0],
        title: flat.title?.[0],
        gradeOrCondition: flat.gradeOrCondition?.[0],
        quantity: flat.quantity?.[0],
        broadLocation: flat.broadLocation?.[0],
        availabilityWindow: flat.availabilityWindow?.[0],
        description: flat.description?.[0],
      });
      return;
    }

    setErrors({});
    if (!isConfigured) {
      setSubmitError(
        'Listing validated, but cannot be saved yet because Supabase backend is not connected (Phase 2/4).'
      );
      return;
    }
    setSubmitError('Listing creation RPC will be wired in Phase 2/4.');
  };

  return (
    <Screen keyboardAware>
      <Card
        title="New Industrial Scrap Listing"
        subtitle="Listings undergo SCRAPIO admin review before becoming visible to approved buyers.">
        {submitError && <ErrorBanner message={submitError} />}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Material Category (Admin-Managed)</Text>
          <View style={styles.chipRow}>
            {DEV_CATEGORIES.map((cat) => {
              const active = categoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategoryId(cat.id)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {cat.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {errors.categoryId && <Text style={styles.err}>{errors.categoryId}</Text>}
        </View>

        <Input
          label="Material Title"
          value={title}
          onChangeText={setTitle}
          placeholder="e.g. CRCA Sheet Punching Offcuts"
          error={errors.title}
        />
        <Input
          label="Grade / Condition"
          value={gradeOrCondition}
          onChangeText={setGradeOrCondition}
          placeholder="e.g. Dry, segregated, oil-free"
          error={errors.gradeOrCondition}
        />
        <Input
          label="Estimated Quantity"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="decimal-pad"
          placeholder="e.g. 12"
          error={errors.quantity}
        />

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Unit</Text>
          <View style={styles.chipRow}>
            {UNITS.map((u) => {
              const active = unit === u;
              return (
                <Pressable
                  key={u}
                  onPress={() => setUnit(u)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{u}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Input
          label="Broad Industrial Area / City"
          value={broadLocation}
          onChangeText={setBroadLocation}
          placeholder="Exact facility address stays masked before deal confirmation"
          error={errors.broadLocation}
        />
        <Input
          label="Preferred Pickup Window"
          value={availabilityWindow}
          onChangeText={setAvailabilityWindow}
          placeholder="e.g. Mon–Sat, 09:00–17:00 IST"
          error={errors.availabilityWindow}
        />
        <Input
          label="Material Description & Loading Notes"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={3}
          error={errors.description}
        />

        <View style={styles.fieldGroup}>
          <Button
            label={`Attach Material Photos (${photoUris.length}/5)`}
            variant="outline"
            onPress={pickPhoto}
          />
        </View>

        <Button label="Submit Listing for Review" onPress={handleSubmit} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fieldGroup: { gap: Spacing.xs },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Palette.steel300,
    backgroundColor: Palette.card,
  },
  chipActive: { backgroundColor: Palette.brandPrimary, borderColor: Palette.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '700', color: Palette.steel700 },
  chipTextActive: { color: '#FFFFFF' },
  err: { fontSize: 12, color: Palette.danger },
});
