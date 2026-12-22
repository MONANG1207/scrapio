import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, ErrorBanner, Input, Screen, SuccessBanner } from '@/components/ui';
import { Palette, Radius, Spacing } from '@/constants/theme';
import { createScrapListing, listActiveCategories } from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_CATEGORIES } from '@/lib/dev/sampleData';
import { createListingSchema } from '@/lib/validation/schemas';
import type { ScrapCategory } from '@/types/domain';

const UNITS: ('MT' | 'kg' | 'lot')[] = ['MT', 'kg', 'lot'];

interface PickedPhoto {
  uri: string;
  mimeType: string;
  fileSizeBytes: number;
  fileName: string;
}

export default function CreateListingScreen() {
  const { business, isConfigured, isDevPreview } = useAuth();
  const [liveCategories, setLiveCategories] = useState<ScrapCategory[]>([]);

  const categories = isDevPreview ? DEV_CATEGORIES : liveCategories;

  const [selectedCategoryId, setSelectedCategoryId] = useState(
    isDevPreview ? (DEV_CATEGORIES[0]?.id ?? '') : ''
  );
  const [title, setTitle] = useState('');
  const [gradeOrCondition, setGradeOrCondition] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<'MT' | 'kg' | 'lot'>('MT');
  const [broadLocation, setBroadLocation] = useState(business?.regionLabel ?? '');
  const [availabilityWindow, setAvailabilityWindow] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listActiveCategories()
      .then((cats) => {
        if (!active) return;
        setLiveCategories(cats);
        setSelectedCategoryId((prev) => prev || (cats[0]?.id ?? ''));
      })
      .catch((err) => {
        if (active) {
          setSubmitError(err instanceof Error ? err.message : 'Unable to load scrap categories.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const activeCategoryId = selectedCategoryId || categories[0]?.id || '';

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
      const mapped: PickedPhoto[] = result.assets.map((a, idx) => ({
        uri: a.uri,
        mimeType: a.mimeType === 'image/png' ? 'image/png' : 'image/jpeg',
        fileSizeBytes: a.fileSize ?? 512000,
        fileName: a.fileName ?? `scrap_${Date.now()}_${idx}.jpg`,
      }));
      setPhotos((prev) => [...prev, ...mapped].slice(0, 5));
    }
  };

  const handleSubmit = async (submitImmediately: boolean) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    const parsed = createListingSchema.safeParse({
      categoryId: activeCategoryId,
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
        'Listing validated, but cannot be saved yet because Supabase backend is not connected.'
      );
      return;
    }
    if (!business?.id) {
      setSubmitError('Complete your business profile before creating a listing.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createScrapListing({
        businessId: business.id,
        categoryId: parsed.data.categoryId,
        title: parsed.data.title,
        description: parsed.data.description,
        gradeOrCondition: parsed.data.gradeOrCondition,
        quantity: parsed.data.quantity,
        unit: parsed.data.unit,
        broadLocation: parsed.data.broadLocation,
        availabilityWindow: parsed.data.availabilityWindow,
        photos,
        submitImmediately,
      });
      setSubmitSuccess(
        submitImmediately
          ? 'Listing submitted for SCRAPIO admin moderation.'
          : 'Draft listing saved.'
      );
      router.replace(`/(app)/(seller)/listings/${created.id}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create scrap listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="New Industrial Scrap Listing"
        subtitle="Listings undergo SCRAPIO admin review before becoming visible to approved buyers.">
        {submitError && <ErrorBanner message={submitError} />}
        {submitSuccess && <SuccessBanner message={submitSuccess} />}

        <View style={styles.fieldGroup}>
          <Text style={styles.label}>Material Category (Admin-Managed)</Text>
          <View style={styles.chipRow}>
            {categories.map((cat) => {
              const active = activeCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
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
            label={`Attach Material Photos (${photos.length}/5)`}
            variant="outline"
            onPress={pickPhoto}
          />
        </View>

        <View style={styles.actionStack}>
          <Button
            label="Submit Listing for Review"
            loading={submitting}
            onPress={() => void handleSubmit(true)}
          />
          <Button
            label="Save as Draft"
            variant="outline"
            loading={submitting}
            onPress={() => void handleSubmit(false)}
          />
        </View>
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
  actionStack: { gap: Spacing.sm },
});
