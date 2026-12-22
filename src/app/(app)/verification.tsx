import * as DocumentPicker from 'expo-document-picker';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Screen,
  StatusBadge,
  SuccessBanner,
} from '@/components/ui';
import { Palette, Spacing } from '@/constants/theme';
import {
  type BusinessDocumentRecord,
  listBusinessDocuments,
  submitBusinessVerification,
  uploadBusinessVerificationDocument,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

interface SelectedDoc {
  name: string;
  uri: string;
  size: number;
  mimeType: string;
}

export default function BusinessVerificationScreen() {
  const { business, verificationStatus, isConfigured, refreshAuthContext } = useAuth();
  const [selectedDocs, setSelectedDocs] = useState<SelectedDoc[]>([]);
  const [uploadedDocs, setUploadedDocs] = useState<BusinessDocumentRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const businessId = business?.id;

  const refreshDocs = useCallback(async () => {
    if (!isConfigured || !businessId) return;
    const docs = await listBusinessDocuments(businessId);
    setUploadedDocs(docs);
  }, [businessId, isConfigured]);

  useEffect(() => {
    if (!isConfigured || !businessId) return;
    let active = true;
    listBusinessDocuments(businessId)
      .then((docs) => {
        if (active) setUploadedDocs(docs);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load verification documents.');
        }
      });
    return () => {
      active = false;
    };
  }, [businessId, isConfigured]);

  const pickDocument = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/jpeg', 'image/png'],
      copyToCacheDirectory: true,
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
    if (size <= 0 || size > MAX_FILE_BYTES) {
      setErrorMsg('File size must be between 1 byte and 10 MB.');
      return;
    }
    setSelectedDocs((prev) => [
      ...prev,
      { name: asset.name, uri: asset.uri, size, mimeType: mime },
    ]);
  };

  const handleSubmitVerification = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (selectedDocs.length === 0 && uploadedDocs.length === 0) {
      setErrorMsg('Attach at least one verification document before submitting.');
      return;
    }
    if (!isConfigured) {
      setErrorMsg(
        'Upload blocked: private Supabase Storage bucket (business-documents) is not connected yet.'
      );
      return;
    }
    if (!business?.id) {
      setErrorMsg('Save your business profile before submitting verification documents.');
      return;
    }

    setSubmitting(true);
    try {
      for (const doc of selectedDocs) {
        await uploadBusinessVerificationDocument({
          businessId: business.id,
          docType: 'registration_kyc',
          fileName: doc.name,
          fileUri: doc.uri,
          mimeType: doc.mimeType,
          fileSizeBytes: doc.size,
        });
      }
      await submitBusinessVerification(business.id);
      setSelectedDocs([]);
      await refreshDocs();
      await refreshAuthContext();
      setSuccessMsg('Verification documents uploaded privately and submitted for admin review.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification submission failed.');
    } finally {
      setSubmitting(false);
    }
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
        {successMsg && <SuccessBanner message={successMsg} />}
        <Button label="Select Document" variant="outline" onPress={pickDocument} />

        {selectedDocs.length === 0 && uploadedDocs.length === 0 ? (
          <EmptyState
            title="No documents attached"
            description="Select PDF or image files from your device to prepare verification."
          />
        ) : (
          <View style={styles.docList}>
            {uploadedDocs.map((doc) => (
              <View key={doc.id} style={styles.docRow}>
                <Text style={styles.docName}>{doc.docType} (Uploaded)</Text>
                <Text style={styles.docMeta}>
                  {doc.mimeType} • {(doc.fileSizeBytes / 1024).toFixed(0)} KB • State:{' '}
                  {doc.reviewState}
                </Text>
              </View>
            ))}
            {selectedDocs.map((doc, idx) => (
              <View key={`${doc.name}-${idx}`} style={styles.docRow}>
                <Text style={styles.docName}>{doc.name} (Ready to upload)</Text>
                <Text style={styles.docMeta}>
                  {doc.mimeType} • {(doc.size / 1024).toFixed(0)} KB
                </Text>
              </View>
            ))}
          </View>
        )}

        <Button
          label="Submit for Admin Review"
          loading={submitting}
          onPress={handleSubmitVerification}
        />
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
