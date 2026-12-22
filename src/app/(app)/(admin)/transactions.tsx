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
  type AdminDealChargeItem,
  adminRecordEwayBill,
  adminRecordInvoice,
  adminRecordSettlement,
  adminUpsertTaxLine,
  getAdminDealCharges,
  listTransactionsOverview,
  type TransactionOverviewItem,
  transitionEntityStatus,
} from '@/lib/api/scrapioApi';
import { useAuth } from '@/lib/auth/AuthContext';
import { DEV_TRANSACTIONS } from '@/lib/dev/sampleData';
import { canTransitionTransaction } from '@/lib/transitions/stateMachine';
import type { TransactionStatus } from '@/types/domain';

export default function AdminTransactionsScreen() {
  const { isDevPreview, isConfigured } = useAuth();
  const [liveTxns, setLiveTxns] = useState<TransactionOverviewItem[]>([]);
  const [hsnInput, setHsnInput] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [ewayBillNumber, setEwayBillNumber] = useState('');
  const [settlementRef, setSettlementRef] = useState('');
  const [adminChargesByTxn, setAdminChargesByTxn] = useState<Record<string, AdminDealChargeItem[]>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const reloadTxns = useCallback(async () => {
    if (isDevPreview || !isConfigured) return;
    const list = await listTransactionsOverview();
    setLiveTxns(list);
  }, [isConfigured, isDevPreview]);

  useEffect(() => {
    if (isDevPreview || !isConfigured) return;
    let active = true;
    listTransactionsOverview()
      .then((list) => {
        if (active) setLiveTxns(list);
      })
      .catch((err) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load transactions.');
        }
      });
    return () => {
      active = false;
    };
  }, [isConfigured, isDevPreview]);

  const transactions = isDevPreview ? DEV_TRANSACTIONS : liveTxns;

  const handleConfirm = async (txnId: string, status: TransactionStatus) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!canTransitionTransaction(status, 'confirmed', 'admin')) {
      setErrorMsg(`Cannot confirm transaction from current state "${status}".`);
      return;
    }
    if (!isConfigured) {
      setErrorMsg('Transaction confirmation requires connected Supabase transition RPC.');
      return;
    }
    setBusyId(txnId);
    try {
      await transitionEntityStatus({
        entityType: 'transaction',
        entityId: txnId,
        targetStatus: 'confirmed',
        reason: 'Admin confirmed B2B transaction',
      });
      await reloadTxns();
      setSuccessMsg('Transaction confirmed and transport job initialized.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Confirmation failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveTaxAndDocs = async (txn: TransactionOverviewItem) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!isConfigured) {
      setErrorMsg('Tax & invoice actions require connected Supabase backend.');
      return;
    }
    setBusyId(txn.id);
    try {
      const taxableValue = Number((txn.quantity * txn.agreedRatePerUnit).toFixed(2));
      if (hsnInput.trim()) {
        await adminUpsertTaxLine({
          transactionId: txn.id,
          materialDescription: txn.materialSummary,
          hsnCode: hsnInput.trim(),
          quantity: txn.quantity,
          unit: txn.unit,
          taxableValue,
        });
      }
      if (invoiceNumber.trim()) {
        await adminRecordInvoice({
          transactionId: txn.id,
          invoiceNumber: invoiceNumber.trim(),
          invoiceDate: new Date().toISOString().slice(0, 10),
          invoiceType: 'seller_tax_invoice',
          issuerParty: txn.sellerLabel,
          recipientParty: txn.buyerLabel,
          taxableValue,
          taxTotal: 0,
        });
      }
      if (ewayBillNumber.trim()) {
        await adminRecordEwayBill({
          transactionId: txn.id,
          ewayBillNumber: ewayBillNumber.trim(),
        });
      }
      if (settlementRef.trim()) {
        await adminRecordSettlement({
          transactionId: txn.id,
          amountDue: taxableValue,
          paymentReference: settlementRef.trim(),
          status: 'settled',
        });
      }
      await reloadTxns();
      setSuccessMsg(`Recorded compliance/tax/settlement updates for ${txn.referenceCode}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save tax/doc metadata.');
    } finally {
      setBusyId(null);
    }
  };

  const handleLoadAdminEconomics = async (txnId: string) => {
    setErrorMsg(null);
    if (!isConfigured) return;
    try {
      const rows = await getAdminDealCharges(txnId);
      setAdminChargesByTxn((prev) => ({ ...prev, [txnId]: rows }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to fetch admin deal economics.');
    }
  };

  return (
    <Screen keyboardAware>
      <Card
        title="Deal Economics, Tax & Audit Governance"
        subtitle="Commission/service-fee rules remain configurable and inactive until confirmed by the project owner. Internal partner costs stay restricted to admin/finance.">
        {errorMsg && <ErrorBanner message={errorMsg} />}
        {successMsg && <SuccessBanner message={successMsg} />}
        <Input
          label="HSN Code (Tax Professional Reviewed)"
          value={hsnInput}
          onChangeText={setHsnInput}
          placeholder="e.g. 7204 (leave blank if not updating)"
        />
        <Input
          label="Invoice Number (Optional)"
          value={invoiceNumber}
          onChangeText={setInvoiceNumber}
          placeholder="e.g. INV-2026-001"
        />
        <Input
          label="E-Way Bill Number (Optional)"
          value={ewayBillNumber}
          onChangeText={setEwayBillNumber}
          placeholder="e.g. EWB-241222-991"
        />
        <Input
          label="Settlement Reference (Optional)"
          value={settlementRef}
          onChangeText={setSettlementRef}
          placeholder="e.g. UTR/NEFT reference"
        />
      </Card>

      {transactions.length === 0 ? (
        <EmptyState
          title="No deals in queue"
          description="Accepted offers awaiting confirmation, tax records, or settlement updates appear here."
        />
      ) : (
        transactions.map((txn) => {
          const adminCharges = adminChargesByTxn[txn.id];
          return (
            <Card key={txn.id} title={txn.referenceCode} subtitle={txn.materialSummary}>
              <View style={styles.row}>
                <StatusBadge label={txn.status} />
                <StatusBadge label={`tax:${txn.taxTreatmentState}`} />
                <StatusBadge label={`settlement:${txn.settlementStatus}`} />
              </View>
              <Text style={styles.line}>Seller: {txn.sellerLabel}</Text>
              <Text style={styles.line}>Buyer: {txn.buyerLabel}</Text>
              <Text style={styles.line}>
                Qty: {txn.quantity} {txn.unit} @ ₹{txn.agreedRatePerUnit}/{txn.unit}
              </Text>
              <Text style={styles.line}>HSN: {txn.hsnCode ?? 'Pending review'}</Text>
              <Text style={styles.line}>Invoice: {txn.invoiceNumber ?? 'Not recorded'}</Text>
              <Text style={styles.line}>E-Way Bill: {txn.ewayBillNumber ?? 'Not recorded'}</Text>

              {(adminCharges ?? txn.charges).map((c) => (
                <View key={c.id} style={styles.chargeRow}>
                  <Text style={styles.chargeTitle}>{c.label}</Text>
                  <Text style={styles.chargeMeta}>
                    {c.calculationBasis} • Status: {c.status}
                  </Text>
                  {'internalPartnerCost' in c && c.internalPartnerCost != null && (
                    <Text style={styles.chargeMeta}>
                      Admin Internal Cost: ₹{c.internalPartnerCost}
                    </Text>
                  )}
                </View>
              ))}

              <View style={styles.btnCol}>
                {txn.status === 'pending_confirmation' && (
                  <Button
                    label="Confirm Transaction"
                    loading={busyId === txn.id}
                    onPress={() => void handleConfirm(txn.id, txn.status)}
                  />
                )}
                {isConfigured && (
                  <>
                    <Button
                      label="Apply Tax / Invoice / Settlement Inputs"
                      variant="outline"
                      loading={busyId === txn.id}
                      onPress={() => void handleSaveTaxAndDocs(txn)}
                    />
                    <Button
                      label="View Admin Internal Economics"
                      variant="secondary"
                      onPress={() => void handleLoadAdminEconomics(txn.id)}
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
  chargeRow: {
    paddingTop: Spacing.xs,
    borderTopWidth: 1,
    borderTopColor: Palette.steel200,
    gap: 2,
  },
  chargeTitle: { fontSize: 13, fontWeight: '700', color: Palette.steel900 },
  chargeMeta: { fontSize: 12, color: Palette.steel500 },
  btnCol: { gap: Spacing.xs, marginTop: Spacing.xs },
});
