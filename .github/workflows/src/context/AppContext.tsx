import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createCalibratedDemoState, createEmptyState, SCHEMA_VERSION } from '../data/seed';
import type {
  Account,
  AppStateData,
  AuditEntry,
  BackupLog,
  FamilyGroup,
  FamilyMembership,
  Obligation,
  Person,
  Recharge,
  Reminder,
  Settlement,
  Transaction,
  UserProfile,
  WeeklyBudgetConfig,
} from '../types/models';
import { getNowTimeHHMM, getTodayISO, makeId } from '../utils/date';
import { advanceReminderDate, computeAllBalances, TRANSACTION_LABELS } from '../utils/ledger';
import { formatMoney, safeAdd, safeSub } from '../utils/money';

const SESSION_KEY = 'money-tracker::active-session';
const ACCOUNTS_LIST_KEY = 'money-tracker::local-profiles';
const userStorageKey = (userId: string) => `money-tracker::v1::${userId}`;

export interface StoredSession {
  userId: string;
  authMode: 'local' | 'google';
  email: string;
  displayName: string;
  googleSub?: string;
}

export interface ToastItem {
  id: string;
  kind: 'success' | 'warning' | 'error' | 'info';
  message: string;
}

export function validateBackupPayload(raw: unknown): { valid: true; data: AppStateData } | { valid: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup file is not a valid JSON object.' };
  }
  const candidate = raw as Partial<AppStateData>;
  if (!candidate.schemaVersion || typeof candidate.schemaVersion !== 'string') {
    return { valid: false, error: 'Missing schemaVersion field. This does not look like a Money Tracker backup.' };
  }
  if (!candidate.profile || !candidate.profile.currency || !candidate.profile.userId) {
    return { valid: false, error: 'Backup is missing valid profile metadata.' };
  }
  if (!Array.isArray(candidate.accounts) || !Array.isArray(candidate.transactions)) {
    return { valid: false, error: 'Backup is missing accounts or transactions arrays.' };
  }
  if (!Array.isArray(candidate.categories) || !Array.isArray(candidate.people)) {
    return { valid: false, error: 'Backup is missing categories or people arrays.' };
  }
  if (!Array.isArray(candidate.obligations) || !Array.isArray(candidate.reminders)) {
    return { valid: false, error: 'Backup is missing obligations or reminders arrays.' };
  }
  return { valid: true, data: candidate as AppStateData };
}

function loadUserData(session: StoredSession): AppStateData {
  try {
    const raw = localStorage.getItem(userStorageKey(session.userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      const checked = validateBackupPayload(parsed);
      if (checked.valid) {
        return {
          ...checked.data,
          profile: {
            ...checked.data.profile,
            userId: session.userId,
            authMode: session.authMode,
            email: session.email,
            displayName: checked.data.profile.displayName || session.displayName,
            googleSub: session.googleSub,
          },
          familyGroups: checked.data.familyGroups ?? [],
          familyMembers: checked.data.familyMembers ?? [],
          sharedRecords: checked.data.sharedRecords ?? [],
          sharingAuditLogs: checked.data.sharingAuditLogs ?? [],
          auditLogs: checked.data.auditLogs ?? [],
          backupLogs: checked.data.backupLogs ?? [],
          settlements: checked.data.settlements ?? [],
          recharges: checked.data.recharges ?? [],
        };
      }
    }
  } catch {
    // Fall back to fresh seeded state if corrupted
  }
  if (session.userId === 'usr_owner_local') {
    return createCalibratedDemoState({
      userId: session.userId,
      authMode: session.authMode,
      email: session.email,
      displayName: session.displayName,
      googleSub: session.googleSub,
    });
  }
  return createEmptyState({
    userId: session.userId,
    authMode: session.authMode,
    email: session.email,
    displayName: session.displayName,
    googleSub: session.googleSub,
  });
}

function appendAudit(logs: AuditEntry[], action: string, entityType: string, entityId: string, summary: string): AuditEntry[] {
  return [
    { id: makeId('aud'), action, entityType, entityId, summary, timestamp: new Date().toISOString() },
    ...logs,
  ].slice(0, 200);
}

interface AppContextValue {
  session: StoredSession | null;
  data: AppStateData | null;
  balances: Record<string, number>;
  savedProfiles: StoredSession[];
  toasts: ToastItem[];
  pushToast: (kind: ToastItem['kind'], message: string) => void;
  dismissToast: (id: string) => void;

  // Auth
  signInLocal: (profile?: { userId?: string; displayName?: string; email?: string; seedDemo?: boolean }) => void;
  signInGoogle: (info: { googleSub: string; email: string; displayName: string }) => void;
  signOut: () => void;

  // Profile & Settings
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateBudget: (patch: Partial<WeeklyBudgetConfig>, recordHistory?: boolean) => void;

  // Accounts & Reconciliation
  addAccount: (input: Omit<Account, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => void;
  updateAccount: (id: string, patch: Partial<Account>) => void;
  reconcileAccount: (accountId: string, actualBalanceMinor: number, reason: string, date: string) => void;

  // Transactions
  addTransaction: (input: Omit<Transaction, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>) => Transaction;
  updateTransaction: (id: string, patch: Partial<Transaction>) => void;
  softDeleteTransaction: (id: string) => void;
  restoreTransaction: (id: string) => void;
  permanentDeleteTransaction: (id: string) => void;
  duplicateTransaction: (id: string) => void;

  // People & Obligations
  addPerson: (input: Omit<Person, 'id' | 'userId' | 'createdAt'>) => Person;
  addObligationWithLedger: (params: {
    kind: Obligation['kind'];
    partyId: string;
    purpose: string;
    amountMinor: number;
    issueDate: string;
    dueDate: string;
    accountId: string;
    createCashMovement: boolean;
    notes?: string;
  }) => void;
  recordSettlement: (params: {
    obligationId: string;
    amountMinor: number;
    date: string;
    accountId: string;
    notes?: string;
  }) => { ok: true } | { ok: false; error: string };
  deleteObligation: (id: string) => void;

  // Recharges
  addRecharge: (input: Omit<Recharge, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'linkedTransactionId'>) => void;
  updateRechargeStatus: (id: string, status: Recharge['status'], accountId?: string) => void;
  deleteRecharge: (id: string) => void;

  // Reminders
  addReminder: (input: Omit<Reminder, 'id' | 'userId' | 'createdAt'>) => void;
  completeReminder: (id: string) => void;
  snoozeReminder: (id: string, minutes: number) => void;
  deleteReminder: (id: string) => void;

  // Backup & Data
  recordBackupLog: (log: Omit<BackupLog, 'id' | 'userId'>) => void;
  restoreFromBackup: (backup: AppStateData) => void;
  resetDemoData: () => void;
  clearAllData: () => void;

  // Family Sharing (FRD Section 17)
  createFamilyGroup: (name: string, sharingMode: FamilyGroup['sharingMode'], sharedCategoryIds: string[]) => void;
  updateFamilyGroup: (id: string, patch: Partial<FamilyGroup>) => void;
  inviteFamilyMember: (groupId: string, displayName: string, email: string, permission: FamilyMembership['permission']) => void;
  updateFamilyMember: (memberId: string, patch: Partial<FamilyMembership>) => void;
  toggleShareTransaction: (txId: string, groupId: string, shared: boolean) => void;
  addSharedFamilyExpense: (params: {
    groupId: string;
    description: string;
    amountMinor: number;
    categoryId: string;
    date: string;
    accountId: string;
    notes?: string;
  }) => void;
  setActiveFamilyViewer: (userId: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readSavedProfiles(): StoredSession[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_LIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [savedProfiles, setSavedProfiles] = useState<StoredSession[]>(() => readSavedProfiles());
  const [session, setSession] = useState<StoredSession | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? (JSON.parse(raw) as StoredSession) : null;
    } catch {
      return null;
    }
  });
  const [data, setData] = useState<AppStateData | null>(() => (session ? loadUserData(session) : null));
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastTimers = useRef<Record<string, number>>({});

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    if (toastTimers.current[id]) {
      window.clearTimeout(toastTimers.current[id]);
      delete toastTimers.current[id];
    }
  }, []);

  const pushToast = useCallback(
    (kind: ToastItem['kind'], message: string) => {
      const id = makeId('tst');
      setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
      toastTimers.current[id] = window.setTimeout(() => dismissToast(id), 4500);
    },
    [dismissToast]
  );

  // Persist user-isolated state whenever data changes.
  useEffect(() => {
    if (!session || !data) return;
    try {
      localStorage.setItem(userStorageKey(session.userId), JSON.stringify(data));
    } catch {
      pushToast('error', 'Browser storage quota exceeded. Please export a backup and remove large receipt images.');
    }
  }, [session, data, pushToast]);

  const registerSavedProfile = useCallback((s: StoredSession) => {
    setSavedProfiles((prev) => {
      const next = [s, ...prev.filter((p) => p.userId !== s.userId)].slice(0, 6);
      localStorage.setItem(ACCOUNTS_LIST_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const signInLocal = useCallback(
    (opts?: { userId?: string; displayName?: string; email?: string; seedDemo?: boolean }) => {
      const uid = opts?.userId ?? 'usr_owner_local';
      const nextSession: StoredSession = {
        userId: uid,
        authMode: 'local',
        email: opts?.email?.trim() || (uid === 'usr_owner_local' ? 'owner@moneytracker.local' : `${uid}@local`),
        displayName: opts?.displayName?.trim() || 'Arjun Mehta',
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      registerSavedProfile(nextSession);

      // If creating a new isolated profile explicitly without demo data
      if (opts?.seedDemo === false && !localStorage.getItem(userStorageKey(uid))) {
        const empty = createEmptyState({
          userId: nextSession.userId,
          email: nextSession.email,
          displayName: nextSession.displayName,
        });
        localStorage.setItem(userStorageKey(uid), JSON.stringify(empty));
        setSession(nextSession);
        setData(empty);
      } else {
        const loaded = loadUserData(nextSession);
        setSession(nextSession);
        setData(loaded);
      }
      pushToast('success', `Welcome back, ${nextSession.displayName}.`);
    },
    [pushToast, registerSavedProfile]
  );

  const signInGoogle = useCallback(
    (info: { googleSub: string; email: string; displayName: string }) => {
      const nextSession: StoredSession = {
        userId: `google_${info.googleSub}`,
        authMode: 'google',
        email: info.email,
        displayName: info.displayName,
        googleSub: info.googleSub,
      };
      localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      registerSavedProfile(nextSession);
      const loaded = loadUserData(nextSession);
      setSession(nextSession);
      setData(loaded);
      pushToast('success', `Signed in with Google as ${info.displayName}.`);
    },
    [pushToast, registerSavedProfile]
  );

  const signOut = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setData(null);
    pushToast('info', 'Signed out securely.');
  }, [pushToast]);

  const mutate = useCallback((fn: (prev: AppStateData) => AppStateData) => {
    setData((prev) => (prev ? fn(prev) : prev));
  }, []);

  const balances = useMemo(() => {
    if (!data) return {};
    return computeAllBalances(data.accounts, data.transactions);
  }, [data]);

  const updateProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      mutate((prev) => {
        const nextProfile = { ...prev.profile, ...patch };
        if (session) {
          const updatedSession: StoredSession = {
            ...session,
            displayName: nextProfile.displayName,
            email: nextProfile.email,
          };
          localStorage.setItem(SESSION_KEY, JSON.stringify(updatedSession));
        }
        return {
          ...prev,
          profile: nextProfile,
          auditLogs: appendAudit(prev.auditLogs, 'Updated Profile', 'profile', prev.profile.userId, 'Saved profile/settings preferences.'),
        };
      });
      pushToast('success', 'Settings saved.');
    },
    [mutate, pushToast, session]
  );

  const updateBudget = useCallback(
    (patch: Partial<WeeklyBudgetConfig>, recordHistory = false) => {
      mutate((prev) => {
        const today = getTodayISO();
        const nextLimit = patch.overallLimitMinor ?? prev.budget.overallLimitMinor;
        const nextHistory =
          recordHistory && patch.overallLimitMinor !== undefined
            ? [...prev.budget.history.filter((h) => h.effectiveDate !== today), { effectiveDate: today, overallLimitMinor: nextLimit }].sort(
                (a, b) => a.effectiveDate.localeCompare(b.effectiveDate)
              )
            : prev.budget.history;
        return {
          ...prev,
          budget: {
            ...prev.budget,
            ...patch,
            effectiveDate: recordHistory ? today : prev.budget.effectiveDate,
            history: nextHistory,
          },
          auditLogs: appendAudit(
            prev.auditLogs,
            'Updated Weekly Budget',
            'budget',
            'weekly',
            `Weekly limit set to ${formatMoney(nextLimit, prev.profile.currency)} effective ${today}.`
          ),
        };
      });
      pushToast('success', 'Weekly budget updated.');
    },
    [mutate, pushToast]
  );

  const addAccount = useCallback(
    (input: Omit<Account, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const acc: Account = {
          ...input,
          id: makeId('acc'),
          userId: prev.profile.userId,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          accounts: [...prev.accounts, acc],
          auditLogs: appendAudit(prev.auditLogs, 'Added Account', 'account', acc.id, `Created ${acc.name} (${acc.type}).`),
        };
      });
      pushToast('success', `Account "${input.name}" added.`);
    },
    [mutate, pushToast]
  );

  const updateAccount = useCallback(
    (id: string, patch: Partial<Account>) => {
      mutate((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a)),
      }));
      pushToast('success', 'Account updated.');
    },
    [mutate, pushToast]
  );

  const reconcileAccount = useCallback(
    (accountId: string, actualBalanceMinor: number, reason: string, date: string) => {
      mutate((prev) => {
        const currentBalances = computeAllBalances(prev.accounts, prev.transactions);
        const current = currentBalances[accountId] ?? 0;
        const delta = safeSub(actualBalanceMinor, current);
        if (delta === 0) return prev;
        const acc = prev.accounts.find((a) => a.id === accountId);
        const now = new Date().toISOString();
        const tx: Transaction = {
          id: makeId('tx'),
          userId: prev.profile.userId,
          type: 'adjustment',
          amountMinor: delta,
          transactionDate: date,
          transactionTime: getNowTimeHHMM(),
          accountId,
          description: `Balance Adjustment — ${acc?.name ?? 'Account'}`,
          notes: `Reason: ${reason}. Reconciled from ${formatMoney(current, prev.profile.currency)} to ${formatMoney(actualBalanceMinor, prev.profile.currency)}.`,
          linkedEntityType: 'reconciliation',
          status: 'posted',
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          transactions: [tx, ...prev.transactions],
          auditLogs: appendAudit(
            prev.auditLogs,
            'Reconciled Balance',
            'account',
            accountId,
            `${acc?.name ?? 'Account'}: ${delta > 0 ? '+' : ''}${formatMoney(delta, prev.profile.currency)} (${reason})`
          ),
        };
      });
      pushToast('success', 'Balance reconciliation entry recorded.');
    },
    [mutate, pushToast]
  );

  const addTransaction = useCallback(
    (input: Omit<Transaction, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>): Transaction => {
      const now = new Date().toISOString();
      const tx: Transaction = {
        ...input,
        id: makeId('tx'),
        userId: data?.profile.userId ?? 'usr_owner_local',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      };
      mutate((prev) => {
        // Auto-share if family group has matching sharing rules
        let nextTx = { ...tx, userId: prev.profile.userId };
        let nextShared = prev.sharedRecords;
        const activeGroup = prev.familyGroups.find((g) => g.status === 'active');
        if (activeGroup && nextTx.type === 'expense') {
          const matchesAll = activeGroup.sharingMode === 'all_expenses';
          const matchesCat =
            activeGroup.sharingMode === 'selected_categories' &&
            Boolean(nextTx.categoryId && activeGroup.sharedCategoryIds.includes(nextTx.categoryId));
          const matchesDate = !activeGroup.sharedFromDate || nextTx.transactionDate >= activeGroup.sharedFromDate;
          if ((matchesAll || matchesCat) && matchesDate) {
            nextTx = {
              ...nextTx,
              isFamilyShared: true,
              familyGroupId: activeGroup.id,
              sharedByUserId: prev.profile.userId,
              sharedByName: prev.profile.displayName,
            };
          }
        }
        if (nextTx.isFamilyShared && nextTx.familyGroupId) {
          nextShared = [
            {
              id: makeId('shr'),
              groupId: nextTx.familyGroupId,
              recordType: 'transaction',
              recordId: nextTx.id,
              sharedBy: prev.profile.userId,
              sharedAt: now,
              sharingScope: 'group',
              active: true,
            },
            ...nextShared,
          ];
        }
        return {
          ...prev,
          transactions: [nextTx, ...prev.transactions],
          sharedRecords: nextShared,
          auditLogs: appendAudit(
            prev.auditLogs,
            `Added ${TRANSACTION_LABELS[nextTx.type]}`,
            'transaction',
            nextTx.id,
            `${nextTx.description} — ${formatMoney(nextTx.amountMinor, prev.profile.currency)}`
          ),
        };
      });
      pushToast('success', `${TRANSACTION_LABELS[input.type]} saved.`);
      return tx;
    },
    [data?.profile.userId, mutate, pushToast]
  );

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Transaction>) => {
      mutate((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t
        ),
        auditLogs: appendAudit(prev.auditLogs, 'Edited Transaction', 'transaction', id, patch.description ?? 'Updated ledger entry.'),
      }));
      pushToast('success', 'Transaction updated and balances recalculated.');
    },
    [mutate, pushToast]
  );

  const softDeleteTransaction = useCallback(
    (id: string) => {
      mutate((prev) => {
        const target = prev.transactions.find((t) => t.id === id);
        if (!target) return prev;

        // If this transaction is a linked settlement, reverse the obligation outstanding balance cleanly (FR-023 / Sec 10).
        let nextObligations = prev.obligations;
        let nextSettlements = prev.settlements;
        if (target.linkedEntityType === 'settlement' && target.linkedEntityId) {
          const settlement = prev.settlements.find((s) => s.id === target.linkedEntityId);
          if (settlement) {
            nextObligations = prev.obligations.map((ob) => {
              if (ob.id !== settlement.obligationId) return ob;
              const restored = Math.min(ob.originalAmountMinor, safeAdd(ob.outstandingAmountMinor, settlement.amountMinor));
              return {
                ...ob,
                outstandingAmountMinor: restored,
                status: restored >= ob.originalAmountMinor ? 'unsettled' : 'partial',
                updatedAt: new Date().toISOString(),
              };
            });
            nextSettlements = prev.settlements.filter((s) => s.id !== settlement.id);
          }
        }

        return {
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === id ? { ...t, status: 'deleted', deletedAt: new Date().toISOString() } : t
          ),
          obligations: nextObligations,
          settlements: nextSettlements,
          auditLogs: appendAudit(
            prev.auditLogs,
            'Soft-Deleted Transaction',
            'transaction',
            id,
            `Moved "${target.description}" (${formatMoney(target.amountMinor, prev.profile.currency)}) to trash.`
          ),
        };
      });
      pushToast('info', 'Transaction moved to trash. Balances updated.');
    },
    [mutate, pushToast]
  );

  const restoreTransaction = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...t, status: 'posted', deletedAt: undefined } : t)),
        auditLogs: appendAudit(prev.auditLogs, 'Restored Transaction', 'transaction', id, 'Restored entry from trash.'),
      }));
      pushToast('success', 'Transaction restored.');
    },
    [mutate, pushToast]
  );

  const permanentDeleteTransaction = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
        auditLogs: appendAudit(prev.auditLogs, 'Permanently Deleted Transaction', 'transaction', id, 'Removed permanently.'),
      }));
      pushToast('warning', 'Transaction permanently deleted.');
    },
    [mutate, pushToast]
  );

  const duplicateTransaction = useCallback(
    (id: string) => {
      const target = data?.transactions.find((t) => t.id === id);
      if (!target) return;
      addTransaction({
        type: target.type,
        amountMinor: target.amountMinor,
        revenueMinor: target.revenueMinor,
        costMinor: target.costMinor,
        transactionDate: getTodayISO(),
        transactionTime: getNowTimeHHMM(),
        categoryId: target.categoryId,
        accountId: target.accountId,
        toAccountId: target.toAccountId,
        description: `${target.description} (Copy)`,
        notes: target.notes,
      });
    },
    [addTransaction, data?.transactions]
  );

  const addPerson = useCallback(
    (input: Omit<Person, 'id' | 'userId' | 'createdAt'>): Person => {
      const person: Person = {
        ...input,
        id: makeId('per'),
        userId: data?.profile.userId ?? 'usr_owner_local',
        createdAt: new Date().toISOString(),
      };
      mutate((prev) => ({
        ...prev,
        people: [person, ...prev.people],
        auditLogs: appendAudit(prev.auditLogs, 'Added Contact/Party', 'person', person.id, `${person.name} (${person.partyType})`),
      }));
      pushToast('success', `${person.name} added.`);
      return person;
    },
    [data?.profile.userId, mutate, pushToast]
  );

  const addObligationWithLedger = useCallback(
    (params: {
      kind: Obligation['kind'];
      partyId: string;
      purpose: string;
      amountMinor: number;
      issueDate: string;
      dueDate: string;
      accountId: string;
      createCashMovement: boolean;
      notes?: string;
    }) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const obId = makeId('ob');
        const party = prev.people.find((p) => p.id === params.partyId);
        let linkedTxId: string | undefined;
        let nextTransactions = prev.transactions;

        if (params.createCashMovement && params.kind !== 'pending_payment') {
          linkedTxId = makeId('tx');
          const txType = params.kind === 'receivable' ? 'lent' : 'borrowed';
          const tx: Transaction = {
            id: linkedTxId,
            userId: prev.profile.userId,
            type: txType,
            amountMinor: params.amountMinor,
            transactionDate: params.issueDate,
            transactionTime: getNowTimeHHMM(),
            accountId: params.accountId,
            description:
              params.kind === 'receivable'
                ? `Lent to ${party?.name ?? 'Person'} — ${params.purpose}`
                : `Borrowed from ${party?.name ?? 'Person'} — ${params.purpose}`,
            notes: params.notes,
            linkedEntityType: 'obligation',
            linkedEntityId: obId,
            status: 'posted',
            createdAt: now,
            updatedAt: now,
          };
          nextTransactions = [tx, ...nextTransactions];
        }

        const ob: Obligation = {
          id: obId,
          userId: prev.profile.userId,
          kind: params.kind,
          partyId: params.partyId,
          purpose: params.purpose,
          originalAmountMinor: params.amountMinor,
          outstandingAmountMinor: params.amountMinor,
          issueDate: params.issueDate,
          dueDate: params.dueDate,
          notes: params.notes,
          linkedTransactionId: linkedTxId,
          status: 'unsettled',
          createdAt: now,
          updatedAt: now,
        };

        return {
          ...prev,
          obligations: [ob, ...prev.obligations],
          transactions: nextTransactions,
          auditLogs: appendAudit(
            prev.auditLogs,
            `Created ${params.kind}`,
            'obligation',
            ob.id,
            `${party?.name ?? 'Party'}: ${params.purpose} (${formatMoney(params.amountMinor, prev.profile.currency)})`
          ),
        };
      });
      pushToast('success', 'Record created and linked balances updated.');
    },
    [mutate, pushToast]
  );

  const recordSettlement = useCallback(
    (params: { obligationId: string; amountMinor: number; date: string; accountId: string; notes?: string }) => {
      if (!data) return { ok: false as const, error: 'No active workspace.' };
      const ob = data.obligations.find((o) => o.id === params.obligationId);
      if (!ob) return { ok: false as const, error: 'Record not found.' };
      if (params.amountMinor <= 0) return { ok: false as const, error: 'Settlement amount must be greater than zero.' };
      if (params.amountMinor > ob.outstandingAmountMinor) {
        return {
          ok: false as const,
          error: `Amount exceeds outstanding balance of ${formatMoney(ob.outstandingAmountMinor, data.profile.currency)}.`,
        };
      }

      mutate((prev) => {
        const target = prev.obligations.find((o) => o.id === params.obligationId);
        if (!target) return prev;
        const party = prev.people.find((p) => p.id === target.partyId);
        const now = new Date().toISOString();
        const setId = makeId('set');
        const txId = makeId('tx');

        const txType: Transaction['type'] =
          target.kind === 'receivable'
            ? 'repayment_in'
            : target.kind === 'payable'
            ? 'repayment_out'
            : 'settlement_out';

        const tx: Transaction = {
          id: txId,
          userId: prev.profile.userId,
          type: txType,
          amountMinor: params.amountMinor,
          transactionDate: params.date,
          transactionTime: getNowTimeHHMM(),
          accountId: params.accountId,
          description:
            target.kind === 'receivable'
              ? `Repayment from ${party?.name ?? 'Person'} — ${target.purpose}`
              : target.kind === 'payable'
              ? `Repayment to ${party?.name ?? 'Person'} — ${target.purpose}`
              : `Settled ${party?.name ?? 'Shop'} — ${target.purpose}`,
          notes: params.notes,
          linkedEntityType: 'settlement',
          linkedEntityId: setId,
          status: 'posted',
          createdAt: now,
          updatedAt: now,
        };

        const settlement: Settlement = {
          id: setId,
          obligationId: target.id,
          amountMinor: params.amountMinor,
          date: params.date,
          accountId: params.accountId,
          notes: params.notes,
          linkedTransactionId: txId,
          createdAt: now,
        };

        const nextOutstanding = safeSub(target.outstandingAmountMinor, params.amountMinor);
        const nextStatus: Obligation['status'] = nextOutstanding <= 0 ? 'settled' : 'partial';

        return {
          ...prev,
          transactions: [tx, ...prev.transactions],
          settlements: [settlement, ...prev.settlements],
          obligations: prev.obligations.map((o) =>
            o.id === target.id
              ? { ...o, outstandingAmountMinor: Math.max(0, nextOutstanding), status: nextStatus, updatedAt: now }
              : o
          ),
          auditLogs: appendAudit(
            prev.auditLogs,
            'Recorded Settlement',
            'obligation',
            target.id,
            `${party?.name ?? 'Party'}: ${formatMoney(params.amountMinor, prev.profile.currency)} (${nextStatus})`
          ),
        };
      });
      pushToast('success', 'Settlement recorded and account balance updated.');
      return { ok: true as const };
    },
    [data, mutate, pushToast]
  );

  const deleteObligation = useCallback(
    (id: string) => {
      mutate((prev) => ({
        ...prev,
        obligations: prev.obligations.map((o) => (o.id === id ? { ...o, deleted: true } : o)),
        auditLogs: appendAudit(prev.auditLogs, 'Deleted Obligation', 'obligation', id, 'Marked record deleted.'),
      }));
      pushToast('info', 'Record removed.');
    },
    [mutate, pushToast]
  );

  const addRecharge = useCallback(
    (input: Omit<Recharge, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'linkedTransactionId'>) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const rchId = makeId('rch');
        let linkedTxId: string | undefined;
        let nextTx = prev.transactions;

        if (input.status === 'paid') {
          linkedTxId = makeId('tx');
          nextTx = [
            {
              id: linkedTxId,
              userId: prev.profile.userId,
              type: 'recharge',
              amountMinor: input.amountMinor,
              transactionDate: input.rechargeDate,
              transactionTime: getNowTimeHHMM(),
              categoryId: 'cat_recharge',
              accountId: input.accountId,
              description: `${input.operator} Recharge — ${input.mobileAlias}`,
              notes: input.number ? `Mobile: ${input.number} • Validity: ${input.validityDays}d` : input.notes,
              linkedEntityType: 'recharge',
              linkedEntityId: rchId,
              status: 'posted',
              createdAt: now,
              updatedAt: now,
            },
            ...prev.transactions,
          ];
        }

        const rch: Recharge = {
          ...input,
          id: rchId,
          userId: prev.profile.userId,
          linkedTransactionId: linkedTxId,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          recharges: [rch, ...prev.recharges],
          transactions: nextTx,
        };
      });
      pushToast('success', input.status === 'paid' ? 'Recharge logged & deducted from account.' : 'Planned recharge saved.');
    },
    [mutate, pushToast]
  );

  const updateRechargeStatus = useCallback(
    (id: string, status: Recharge['status'], accountId?: string) => {
      mutate((prev) => {
        const r = prev.recharges.find((item) => item.id === id);
        if (!r) return prev;
        const now = new Date().toISOString();
        let nextTx = prev.transactions;
        let linkedTxId = r.linkedTransactionId;
        const useAccount = accountId ?? r.accountId;

        if (status === 'paid' && !linkedTxId) {
          linkedTxId = makeId('tx');
          nextTx = [
            {
              id: linkedTxId,
              userId: prev.profile.userId,
              type: 'recharge',
              amountMinor: r.amountMinor,
              transactionDate: getTodayISO(),
              transactionTime: getNowTimeHHMM(),
              categoryId: 'cat_recharge',
              accountId: useAccount,
              description: `${r.operator} Recharge — ${r.mobileAlias}`,
              notes: r.number ? `Mobile: ${r.number}` : undefined,
              linkedEntityType: 'recharge',
              linkedEntityId: r.id,
              status: 'posted',
              createdAt: now,
              updatedAt: now,
            },
            ...prev.transactions,
          ];
        } else if (status !== 'paid' && linkedTxId) {
          // Reverse linked expense if cancelled or moved back to planned.
          nextTx = prev.transactions.map((t) =>
            t.id === linkedTxId ? { ...t, status: 'deleted', deletedAt: now } : t
          );
          linkedTxId = undefined;
        }

        return {
          ...prev,
          recharges: prev.recharges.map((item) =>
            item.id === id ? { ...item, status, accountId: useAccount, linkedTransactionId: linkedTxId, updatedAt: now } : item
          ),
          transactions: nextTx,
        };
      });
      pushToast('success', `Recharge marked as ${status}.`);
    },
    [mutate, pushToast]
  );

  const deleteRecharge = useCallback(
    (id: string) => {
      mutate((prev) => {
        const r = prev.recharges.find((item) => item.id === id);
        return {
          ...prev,
          recharges: prev.recharges.filter((item) => item.id !== id),
          transactions: r?.linkedTransactionId
            ? prev.transactions.map((t) =>
                t.id === r.linkedTransactionId ? { ...t, status: 'deleted', deletedAt: new Date().toISOString() } : t
              )
            : prev.transactions,
        };
      });
      pushToast('info', 'Recharge removed.');
    },
    [mutate, pushToast]
  );

  const addReminder = useCallback(
    (input: Omit<Reminder, 'id' | 'userId' | 'createdAt'>) => {
      mutate((prev) => ({
        ...prev,
        reminders: [
          { ...input, id: makeId('rem'), userId: prev.profile.userId, createdAt: new Date().toISOString() },
          ...prev.reminders,
        ],
      }));
      pushToast('success', 'Reminder created.');
    },
    [mutate, pushToast]
  );

  const completeReminder = useCallback(
    (id: string) => {
      mutate((prev) => {
        const target = prev.reminders.find((r) => r.id === id);
        if (!target) return prev;
        const nextList = prev.reminders.map((r) =>
          r.id === id ? { ...r, status: 'completed' as const } : r
        );
        // Spawn next occurrence for repeating reminders
        if (target.repeatRule !== 'none') {
          nextList.unshift({
            ...target,
            id: makeId('rem'),
            dueAt: advanceReminderDate(target.dueAt, target.repeatRule),
            status: 'active',
            snoozedUntil: undefined,
            createdAt: new Date().toISOString(),
          });
        }
        return { ...prev, reminders: nextList };
      });
      pushToast('success', 'Reminder marked complete.');
    },
    [mutate, pushToast]
  );

  const snoozeReminder = useCallback(
    (id: string, minutes: number) => {
      const until = new Date(Date.now() + minutes * 60_000).toISOString().slice(0, 16);
      mutate((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === id ? { ...r, status: 'snoozed', snoozedUntil: until } : r
        ),
      }));
      pushToast('info', `Reminder snoozed.`);
    },
    [mutate, pushToast]
  );

  const deleteReminder = useCallback(
    (id: string) => {
      mutate((prev) => ({ ...prev, reminders: prev.reminders.filter((r) => r.id !== id) }));
      pushToast('info', 'Reminder deleted.');
    },
    [mutate, pushToast]
  );

  const recordBackupLog = useCallback(
    (log: Omit<BackupLog, 'id' | 'userId'>) => {
      mutate((prev) => ({
        ...prev,
        profile: log.status === 'success' ? { ...prev.profile, lastBackupAt: log.createdAt } : prev.profile,
        backupLogs: [{ ...log, id: makeId('bkp'), userId: prev.profile.userId }, ...prev.backupLogs].slice(0, 30),
      }));
    },
    [mutate]
  );

  const restoreFromBackup = useCallback(
    (backup: AppStateData) => {
      if (!session) return;
      const restored: AppStateData = {
        ...backup,
        schemaVersion: backup.schemaVersion || SCHEMA_VERSION,
        profile: {
          ...backup.profile,
          userId: session.userId,
          authMode: session.authMode,
        },
        auditLogs: appendAudit(
          backup.auditLogs ?? [],
          'Restored Backup',
          'backup',
          'restore',
          `Restored snapshot containing ${backup.transactions.length} transactions.`
        ),
      };
      setData(restored);
      pushToast('success', 'Backup validated and restored successfully.');
    },
    [pushToast, session]
  );

  const resetDemoData = useCallback(() => {
    if (!session) return;
    const fresh = createCalibratedDemoState({
      userId: session.userId,
      authMode: session.authMode,
      email: session.email,
      displayName: data?.profile.displayName || session.displayName,
    });
    setData(fresh);
    pushToast('success', 'Demo data restored to FRD Appendix A baseline.');
  }, [data?.profile.displayName, pushToast, session]);

  const clearAllData = useCallback(() => {
    if (!session) return;
    const empty = createEmptyState({
      userId: session.userId,
      authMode: session.authMode,
      email: session.email,
      displayName: data?.profile.displayName || session.displayName,
      currency: data?.profile.currency ?? 'INR',
    });
    setData(empty);
    pushToast('warning', 'All personal records cleared. Started fresh workspace.');
  }, [data?.profile.currency, data?.profile.displayName, pushToast, session]);

  // Family Sharing (FRD Section 17)
  const createFamilyGroup = useCallback(
    (name: string, sharingMode: FamilyGroup['sharingMode'], sharedCategoryIds: string[]) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const gid = makeId('fam');
        const grp: FamilyGroup = {
          id: gid,
          ownerUserId: prev.profile.userId,
          name,
          status: 'active',
          sharingMode,
          sharedCategoryIds,
          sharedFromDate: getTodayISO(),
          createdAt: now,
        };
        const ownerMem: FamilyMembership = {
          id: makeId('mem'),
          groupId: gid,
          userId: prev.profile.userId,
          displayName: prev.profile.displayName,
          email: prev.profile.email,
          role: 'owner',
          permission: 'manage',
          invitationStatus: 'accepted',
          invitedAt: now,
          joinedAt: now,
        };
        return {
          ...prev,
          familyGroups: [grp, ...prev.familyGroups],
          familyMembers: [ownerMem, ...prev.familyMembers],
          activeFamilyViewerId: prev.profile.userId,
          sharingAuditLogs: [
            {
              id: makeId('sa'),
              groupId: gid,
              actorUserId: prev.profile.userId,
              actorName: prev.profile.displayName,
              action: 'Created family group',
              target: name,
              timestamp: now,
            },
            ...prev.sharingAuditLogs,
          ],
        };
      });
      pushToast('success', `Family group "${name}" created.`);
    },
    [mutate, pushToast]
  );

  const updateFamilyGroup = useCallback(
    (id: string, patch: Partial<FamilyGroup>) => {
      mutate((prev) => ({
        ...prev,
        familyGroups: prev.familyGroups.map((g) => (g.id === id ? { ...g, ...patch } : g)),
        sharingAuditLogs: [
          {
            id: makeId('sa'),
            groupId: id,
            actorUserId: prev.profile.userId,
            actorName: prev.profile.displayName,
            action: 'Updated sharing scope',
            target: patch.sharingMode ? `Mode: ${patch.sharingMode}` : 'Updated group rules',
            timestamp: new Date().toISOString(),
          },
          ...prev.sharingAuditLogs,
        ],
      }));
      pushToast('success', 'Family sharing rules updated.');
    },
    [mutate, pushToast]
  );

  const inviteFamilyMember = useCallback(
    (groupId: string, displayName: string, email: string, permission: FamilyMembership['permission']) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const mem: FamilyMembership = {
          id: makeId('mem'),
          groupId,
          userId: makeId('usr_fam'),
          displayName,
          email,
          role: 'member',
          permission,
          invitationStatus: 'pending',
          invitedAt: now,
        };
        return {
          ...prev,
          familyMembers: [...prev.familyMembers, mem],
          sharingAuditLogs: [
            {
              id: makeId('sa'),
              groupId,
              actorUserId: prev.profile.userId,
              actorName: prev.profile.displayName,
              action: 'Invited member',
              target: `${displayName} (${email}) — ${permission}`,
              timestamp: now,
            },
            ...prev.sharingAuditLogs,
          ],
        };
      });
      pushToast('success', `Invitation created for ${displayName}.`);
    },
    [mutate, pushToast]
  );

  const updateFamilyMember = useCallback(
    (memberId: string, patch: Partial<FamilyMembership>) => {
      mutate((prev) => {
        const mem = prev.familyMembers.find((m) => m.id === memberId);
        if (!mem) return prev;
        const now = new Date().toISOString();
        const action =
          patch.invitationStatus === 'revoked'
            ? 'Revoked member access'
            : patch.invitationStatus === 'accepted'
            ? 'Accepted invitation'
            : 'Changed permission';
        return {
          ...prev,
          familyMembers: prev.familyMembers.map((m) =>
            m.id === memberId
              ? {
                  ...m,
                  ...patch,
                  joinedAt: patch.invitationStatus === 'accepted' ? now : m.joinedAt,
                  revokedAt: patch.invitationStatus === 'revoked' ? now : m.revokedAt,
                }
              : m
          ),
          sharingAuditLogs: [
            {
              id: makeId('sa'),
              groupId: mem.groupId,
              actorUserId: prev.profile.userId,
              actorName: prev.profile.displayName,
              action,
              target: `${mem.displayName}${patch.permission ? ` (${patch.permission})` : ''}`,
              timestamp: now,
            },
            ...prev.sharingAuditLogs,
          ],
        };
      });
      pushToast('info', 'Family member updated.');
    },
    [mutate, pushToast]
  );

  const toggleShareTransaction = useCallback(
    (txId: string, groupId: string, shared: boolean) => {
      mutate((prev) => {
        const tx = prev.transactions.find((t) => t.id === txId);
        if (!tx) return prev;
        const now = new Date().toISOString();
        return {
          ...prev,
          transactions: prev.transactions.map((t) =>
            t.id === txId
              ? {
                  ...t,
                  isFamilyShared: shared,
                  familyGroupId: shared ? groupId : undefined,
                  sharedByUserId: shared ? prev.profile.userId : undefined,
                  sharedByName: shared ? prev.profile.displayName : undefined,
                }
              : t
          ),
          sharedRecords: shared
            ? [
                {
                  id: makeId('shr'),
                  groupId,
                  recordType: 'transaction',
                  recordId: txId,
                  sharedBy: prev.profile.userId,
                  sharedAt: now,
                  sharingScope: 'group',
                  active: true,
                },
                ...prev.sharedRecords,
              ]
            : prev.sharedRecords.map((sr) => (sr.recordId === txId && sr.groupId === groupId ? { ...sr, active: false } : sr)),
          sharingAuditLogs: [
            {
              id: makeId('sa'),
              groupId,
              actorUserId: prev.profile.userId,
              actorName: prev.profile.displayName,
              action: shared ? 'Shared expense' : 'Stopped sharing expense',
              target: tx.description,
              timestamp: now,
            },
            ...prev.sharingAuditLogs,
          ],
        };
      });
      pushToast('success', shared ? 'Expense shared with family group.' : 'Expense removed from family view.');
    },
    [mutate, pushToast]
  );

  const addSharedFamilyExpense = useCallback(
    (params: {
      groupId: string;
      description: string;
      amountMinor: number;
      categoryId: string;
      date: string;
      accountId: string;
      notes?: string;
    }) => {
      mutate((prev) => {
        const now = new Date().toISOString();
        const viewerId = prev.activeFamilyViewerId || prev.profile.userId;
        const viewer = prev.familyMembers.find((m) => m.userId === viewerId && m.groupId === params.groupId);
        const actorName = viewer?.displayName ?? prev.profile.displayName;
        const txId = makeId('tx');
        const tx: Transaction = {
          id: txId,
          userId: prev.profile.userId,
          type: 'expense',
          amountMinor: params.amountMinor,
          transactionDate: params.date,
          transactionTime: getNowTimeHHMM(),
          categoryId: params.categoryId,
          accountId: params.accountId,
          description: params.description,
          notes: params.notes,
          status: 'posted',
          createdAt: now,
          updatedAt: now,
          isFamilyShared: true,
          familyGroupId: params.groupId,
          sharedByUserId: viewerId,
          sharedByName: actorName,
        };
        return {
          ...prev,
          transactions: [tx, ...prev.transactions],
          sharedRecords: [
            {
              id: makeId('shr'),
              groupId: params.groupId,
              recordType: 'transaction',
              recordId: txId,
              sharedBy: viewerId,
              sharedAt: now,
              sharingScope: 'group',
              active: true,
            },
            ...prev.sharedRecords,
          ],
          sharingAuditLogs: [
            {
              id: makeId('sa'),
              groupId: params.groupId,
              actorUserId: viewerId,
              actorName,
              action: 'Added shared expense',
              target: `${params.description} — ${formatMoney(params.amountMinor, prev.profile.currency)}`,
              timestamp: now,
            },
            ...prev.sharingAuditLogs,
          ],
        };
      });
      pushToast('success', 'Shared family expense added.');
    },
    [mutate, pushToast]
  );

  const setActiveFamilyViewer = useCallback(
    (userId: string) => {
      mutate((prev) => ({ ...prev, activeFamilyViewerId: userId }));
    },
    [mutate]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      session,
      data,
      balances,
      savedProfiles,
      toasts,
      pushToast,
      dismissToast,
      signInLocal,
      signInGoogle,
      signOut,
      updateProfile,
      updateBudget,
      addAccount,
      updateAccount,
      reconcileAccount,
      addTransaction,
      updateTransaction,
      softDeleteTransaction,
      restoreTransaction,
      permanentDeleteTransaction,
      duplicateTransaction,
      addPerson,
      addObligationWithLedger,
      recordSettlement,
      deleteObligation,
      addRecharge,
      updateRechargeStatus,
      deleteRecharge,
      addReminder,
      completeReminder,
      snoozeReminder,
      deleteReminder,
      recordBackupLog,
      restoreFromBackup,
      resetDemoData,
      clearAllData,
      createFamilyGroup,
      updateFamilyGroup,
      inviteFamilyMember,
      updateFamilyMember,
      toggleShareTransaction,
      addSharedFamilyExpense,
      setActiveFamilyViewer,
    }),
    [
      session,
      data,
      balances,
      savedProfiles,
      toasts,
      pushToast,
      dismissToast,
      signInLocal,
      signInGoogle,
      signOut,
      updateProfile,
      updateBudget,
      addAccount,
      updateAccount,
      reconcileAccount,
      addTransaction,
      updateTransaction,
      softDeleteTransaction,
      restoreTransaction,
      permanentDeleteTransaction,
      duplicateTransaction,
      addPerson,
      addObligationWithLedger,
      recordSettlement,
      deleteObligation,
      addRecharge,
      updateRechargeStatus,
      deleteRecharge,
      addReminder,
      completeReminder,
      snoozeReminder,
      deleteReminder,
      recordBackupLog,
      restoreFromBackup,
      resetDemoData,
      clearAllData,
      createFamilyGroup,
      updateFamilyGroup,
      inviteFamilyMember,
      updateFamilyMember,
      toggleShareTransaction,
      addSharedFamilyExpense,
      setActiveFamilyViewer,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
