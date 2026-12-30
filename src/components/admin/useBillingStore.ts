import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminPaymentVerification,
  RecurringBillingRule,
  initialRecurringBillingRules,
} from '../../data/adminMockData.ts';
import { deleteBill, fetchBilling, saveBilling, useSpreadsheetAuth } from '../../services/sheetsAuth.ts';

const BILLS_KEY = 'rbe_admin_payments';
const RULE_KEY = 'rbe_admin_billing_rule';
const PENDING_KEY = 'rbe_admin_unsaved_bills'; // ID yang belum sampai ke spreadsheet

function readLocal<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') || fallback;
  } catch {
    return fallback;
  }
}

/** Tagihan dan tarif SPP: sumber utamanya spreadsheet, perangkat hanya cadangan */
export function useBillingStore() {
  const [payments, setPayments] = useState<AdminPaymentVerification[]>(() => readLocal(BILLS_KEY, []));
  const [billingRules, setBillingRules] = useState<RecurringBillingRule[]>(() => {
    const rule = readLocal<RecurringBillingRule | null>(RULE_KEY, null);
    return rule ? [rule] : initialRecurringBillingRules;
  });
  const [billingState, setBillingState] = useState<'loading' | 'ready' | 'error'>(
    useSpreadsheetAuth ? 'loading' : 'ready'
  );
  const [billingUnsaved, setUnsaved] = useState(false);
  const [retry, setRetry] = useState(0);
  const saved = useRef(new Map<string, string>()); // isi yang sudah ada di spreadsheet
  const savedRule = useRef('');

  const reloadBilling = useCallback(async (quiet?: boolean) => {
    if (!useSpreadsheetAuth) return;
    if (quiet !== true) setBillingState('loading');
    try {
      const server = await fetchBilling();
      saved.current = new Map(server.bills.map((b) => [b.id, JSON.stringify(b)]));
      if (server.rule) savedRule.current = JSON.stringify(server.rule);
      const local = readLocal<AdminPaymentVerification[]>(BILLS_KEY, []);
      const pending = new Set(readLocal<string[]>(PENDING_KEY, []));
      const byId = new Map(server.bills.map((b) => [b.id, b]));
      // Catatan perangkat menang hanya jika belum pernah sampai ke spreadsheet
      local.forEach((b) => {
        if (pending.has(b.id)) byId.set(b.id, b);
      });
      setPayments([...byId.values()].reverse());
      if (server.rule) setBillingRules([server.rule]);
      setBillingState('ready');
    } catch (e) {
      console.warn('Gagal memuat tagihan:', e);
      if (quiet !== true) setBillingState('error');
    }
  }, []);

  useEffect(() => {
    reloadBilling();
  }, [reloadBilling]);

  useEffect(() => {
    if (billingState !== 'ready') return;
    localStorage.setItem(BILLS_KEY, JSON.stringify(payments));
    const rule = billingRules[0];
    if (rule) localStorage.setItem(RULE_KEY, JSON.stringify(rule));
    if (!useSpreadsheetAuth) return;

    const bills = payments.filter((b) => saved.current.get(b.id) !== JSON.stringify(b));
    const ruleChanged = Boolean(rule) && savedRule.current !== JSON.stringify(rule);
    if (!bills.length && !ruleChanged) return;

    const ids = bills.map((b) => b.id);
    localStorage.setItem(PENDING_KEY, JSON.stringify([...new Set([...readLocal<string[]>(PENDING_KEY, []), ...ids])]));
    saveBilling({ bills, rule: ruleChanged ? rule : undefined })
      .then(() => {
        bills.forEach((b) => saved.current.set(b.id, JSON.stringify(b)));
        if (ruleChanged) savedRule.current = JSON.stringify(rule);
        const left = readLocal<string[]>(PENDING_KEY, []).filter((id) => !ids.includes(id));
        localStorage.setItem(PENDING_KEY, JSON.stringify(left));
        setUnsaved(false);
        // Tarif baru: ambil tagihan otomatis yang dibuat server
        if (ruleChanged && rule?.auto) reloadBilling(true);
      })
      .catch((e) => {
        console.warn('Gagal menyimpan tagihan:', e);
        setUnsaved(true);
      });
  }, [payments, billingRules, billingState, retry]);

  const retrySave = () => setRetry((n) => n + 1);

  const removeBill = async (id: string) => {
    if (useSpreadsheetAuth) await deleteBill(id);
    saved.current.delete(id);
    const left = readLocal<string[]>(PENDING_KEY, []).filter((x) => x !== id);
    localStorage.setItem(PENDING_KEY, JSON.stringify(left));
    setPayments((prev) => prev.filter((b) => b.id !== id));
  };

  return {
    removeBill,
    payments,
    setPayments,
    billingRules,
    setBillingRules,
    billingState,
    reloadBilling,
    billingUnsaved,
    retrySave,
  };
}
