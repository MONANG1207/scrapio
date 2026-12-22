import * as DocumentPicker from 'expo-document-picker';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, EmptyState, ErrorBanner, Screen, StatusBadge } from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth/AuthContext';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

interface SelectedDoc {
  name: string;
  size: number;
  mimeType: string;
}

export default function BusinessVerificationScreen() {
  const { verificationStatus, isConfigured } = useAuth();
  const [selectedDocs, setSelectedDocs] = useState<SelectedDoc[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pickDocument = async () => {
    setErrorMsg(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: false,
    });
    if (result.canceled || !result.assets?.[0]) {
      return;
    }
    const asset = result.assets[0];
    const mime = asset.mimeType ?? '';
    const size = asset.size ?? 0;

    if (!ALLOWED_MIME_TYPES.has(mime)) {
      setErrorMsg('Unsupported file type. Upload PDF, JPG, or PNG documents only.');
      return;
    }
    if (size > MAX_FILE_BYTES) {
      setErrorMsg('File exceeds 10 MB limit.');
      return;
    }
    setSelectedDocs((prev) => [...prev, { name: asset.name, size, mimeType: mime }]);
  };

  const handleSubmitVerification = () => {
    if (selectedDocs.length === 0) {
      setErrorMsg('Attach at least one verification document before submitting.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Upload blocked: private Supabase Storage bucket (business-documents) is not connected yet.'
      );
      return;
    }
    setErrorMsg('Private signed upload pipeline will be enabled in Phase 2/3.');
  };

  return (
    <Screen>
      <Card
        title="Business Verification Submission"
        subtitle="Documents are stored in private storage buckets with strict RLS access.">
        <View style={styles.row}>
          <Text style={styles.label}>Current Verification State:</Text>
          <StatusBadge label={verificationStatus} />
        </View>
        <Text style={styles.note}>
          Required document checklist remains configurable pending final business policy
          (e.g., GST certificate, factory/trade registration, or authorized signatory letter).
        </Text>
      </Card>

      <Card title="Attach Documents (PDF / JPG / PNG, max 10 MB)">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        <Button label="Select Document" variant="outline" onPress={pickDocument} />

        {selectedDocs.length === 0 ? (
          <EmptyState
            title="No documents attached"
            description="Select PDF or image files from your device to prepare verification."
          />
        ) : (
          <View style={styles.docList}>
            {selectedDocs.map((doc, idx) => (
              <View key={`${doc.name}-${idx}`} style={styles.docRow}>
                <Text style={styles.docName}>{doc.name}</Text>
                <Text style={styles.docMeta}>
                  {doc.mimeType} • {(doc.size / 1024).toFixed(0)} KB
                </Text>
              </View>
            ))}
          </View>
        )}

        <Button label="Submit for Admin Review" onPress={handleSubmitVerification} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { fontSize: 13, fontWeight: '600', color: Palette.steel700 },
  note: { fontSize: 12, lineHeight: 18, color: Palette.steel500 },
  docList: { gap: Spacing.sm },
  docRow: {
    padding: Spacing.md,
    backgroundColor: Palette.steel100,
    borderRadius: 8,
    gap: 2,
  },
  docName: { fontSize: 14, fontWeight: '600', color: Palette.steel900 },
  docMeta: { fontSize: 12, color: Palette.steel500 },
});
