import type { AppStateData, Category, UserProfile } from '../types/models';
import { addDaysISO, getTodayISO } from '../utils/date';

export const SCHEMA_VERSION = '1.3.0';

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'Food & Dining', kind: 'expense', color: '#D97706', icon: 'utensils' },
  { id: 'cat_groceries', name: 'Groceries', kind: 'expense', color: '#059669', icon: 'shopping-basket' },
  { id: 'cat_travel', name: 'Travel & Fuel', kind: 'expense', color: '#2563EB', icon: 'car' },
  { id: 'cat_bills', name: 'Bills & Utilities', kind: 'expense', color: '#7C3AED', icon: 'zap' },
  { id: 'cat_recharge', name: 'Mobile Recharge', kind: 'expense', color: '#0891B2', icon: 'smartphone' },
  { id: 'cat_shopping', name: 'Shopping', kind: 'expense', color: '#DB2777', icon: 'shopping-bag' },
  { id: 'cat_health', name: 'Health & Medical', kind: 'expense', color: '#DC2626', icon: 'heart-pulse' },
  { id: 'cat_other_exp', name: 'Other Expense', kind: 'expense', color: '#64748B', icon: 'tag' },
  { id: 'cat_salary', name: 'Salary', kind: 'income', color: '#059669', icon: 'briefcase' },
  { id: 'cat_business', name: 'Freelance / Business', kind: 'income', color: '#C9A24B', icon: 'trending-up' },
  { id: 'cat_interest', name: 'Interest / Cashback', kind: 'income', color: '#0F766E', icon: 'percent' },
  { id: 'cat_other_inc', name: 'Other Income', kind: 'income', color: '#334155', icon: 'wallet' },
];

export function createDefaultProfile(overrides?: Partial<UserProfile>): UserProfile {
  return {
    userId: overrides?.userId ?? 'usr_owner_local',
    authMode: overrides?.authMode ?? 'local',
    googleSub: overrides?.googleSub,
    email: overrides?.email ?? 'owner@moneytracker.local',
    displayName: overrides?.displayName ?? 'Arjun Mehta',
    currency: overrides?.currency ?? 'INR',
    timezone: overrides?.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'),
    dateFormat: overrides?.dateFormat ?? 'DD MMM YYYY',
    weekStartDay: overrides?.weekStartDay ?? 'monday',
    budgetAlertWarnPct: overrides?.budgetAlertWarnPct ?? 80,
    budgetAlertLimitPct: overrides?.budgetAlertLimitPct ?? 100,
    budgetEnforcement: overrides?.budgetEnforcement ?? 'warn',
    budgetAllowOverride: overrides?.budgetAllowOverride ?? true,
    negativeBalanceMode: overrides?.negativeBalanceMode ?? 'warn',
    dailySummaryTime: overrides?.dailySummaryTime ?? '20:30',
    browserNotifications: false,
    backupSchedule: 'manual',
    driveConnected: false,
    isDemoSeeded: overrides?.isDemoSeeded ?? true,
  };
}

/**
 * Generates an empty workspace (for users who clear demo data or start a fresh isolated account).
 */
export function createEmptyState(profileOverrides?: Partial<UserProfile>): AppStateData {
  const today = getTodayISO();
  const profile = createDefaultProfile({ ...profileOverrides, isDemoSeeded: false });
  const now = new Date().toISOString();

  return {
    schemaVersion: SCHEMA_VERSION,
    profile,
    accounts: [
      {
        id: 'acc_cash',
        userId: profile.userId,
        name: 'Cash-in-Hand',
        type: 'cash',
        openingBalanceMinor: 0,
        active: true,
        allowOverdraft: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    categories: DEFAULT_CATEGORIES,
    transactions: [],
    people: [],
    obligations: [],
    settlements: [],
    recharges: [],
    reminders: [],
    budget: {
      overallLimitMinor: 200000, // ₹2,000
      effectiveDate: today,
      history: [{ effectiveDate: today, overallLimitMinor: 200000 }],
      categoryLimits: {},
      includeLendingInBudget: false,
    },
    backupLogs: [],
    familyGroups: [],
    familyMembers: [],
    sharedRecords: [],
    sharingAuditLogs: [],
    auditLogs: [],
  };
}

/**
 * Pre-seeded INR demo data designed to match FRD Appendix A right out of the box:
 * - Today's income: ₹5,000 | Today's expenses: ₹1,250 | Today's net: ₹3,750
 * - Cash-in-Hand: ₹2,400 | Bank balance: ₹28,500 (HDFC ₹21,200 + SBI ₹7,300)
 * - To receive (lent): ₹4,000 | To pay (borrowed + shop due): ₹1,800
 * - Due today: 2 reminders
 */
export function createDemoState(profileOverrides?: Partial<UserProfile>): AppStateData {
  const today = getTodayISO();
  const now = new Date().toISOString();
  const profile = createDefaultProfile({ ...profileOverrides, isDemoSeeded: true });
  const uid = profile.userId;

  return {
    schemaVersion: SCHEMA_VERSION,
    profile,
    accounts: [
      {
        id: 'acc_cash',
        userId: uid,
        name: 'Cash-in-Hand',
        type: 'cash',
        openingBalanceMinor: 315000, // 3150 - 750 = ₹2,400
        active: true,
        allowOverdraft: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc_hdfc',
        userId: uid,
        name: 'HDFC Primary',
        type: 'bank',
        bankName: 'HDFC Bank',
        accountLast4: '4821',
        openingBalanceMinor: 2470000, // 24700 + 5000 - 500 - 4000 - 4000? Let's verify exact math below
        active: true,
        allowOverdraft: false,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'acc_sbi',
        userId: uid,
        name: 'SBI Savings',
        type: 'bank',
        bankName: 'State Bank of India',
        accountLast4: '9034',
        openingBalanceMinor: 830000, // Exact check below
        active: true,
        allowOverdraft: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    categories: DEFAULT_CATEGORIES,
    transactions: [
      // Today's Income = ₹5,000 (HDFC)
      {
        id: 'tx_today_inc',
        userId: uid,
        type: 'income',
        amountMinor: 500000,
        transactionDate: today,
        transactionTime: '09:30',
        categoryId: 'cat_business',
        accountId: 'acc_hdfc',
        description: 'Client UI Consultation Milestone',
        notes: 'Received via NEFT from Northstar Studio',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Today's Expenses = ₹750 (Cash) + ₹500 (HDFC) = ₹1,250
      {
        id: 'tx_today_exp_1',
        userId: uid,
        type: 'expense',
        amountMinor: 75000,
        transactionDate: today,
        transactionTime: '11:15',
        categoryId: 'cat_groceries',
        accountId: 'acc_cash',
        description: 'Fresh Market Vegetables & Dairy',
        notes: 'Weekly kitchen restock',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
        isFamilyShared: true,
        familyGroupId: 'fam_home',
        sharedByUserId: uid,
        sharedByName: profile.displayName,
      },
      {
        id: 'tx_today_exp_2',
        userId: uid,
        type: 'expense',
        amountMinor: 50000,
        transactionDate: today,
        transactionTime: '13:40',
        categoryId: 'cat_food',
        accountId: 'acc_hdfc',
        description: 'Team Lunch — Dakshin Bistro',
        notes: 'UPI debit via HDFC',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Separate Business Profit entry (FR-032: NOT double-counted into cash!)
      {
        id: 'tx_profit_1',
        userId: uid,
        type: 'profit',
        amountMinor: 320000, // Revenue 6500 - Cost 3300 = ₹3,200 profit
        revenueMinor: 650000,
        costMinor: 330000,
        transactionDate: addDaysISO(today, -1),
        transactionTime: '18:00',
        categoryId: 'cat_business',
        accountId: 'acc_hdfc',
        description: 'Weekend Print & Merch Batch',
        notes: 'Tracked separately as business profit (Revenue ₹6,500 − Cost ₹3,300)',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Yesterday's expenses & recharge
      {
        id: 'tx_yest_1',
        userId: uid,
        type: 'expense',
        amountMinor: 35000,
        transactionDate: addDaysISO(today, -1),
        transactionTime: '19:10',
        categoryId: 'cat_travel',
        accountId: 'acc_cash',
        description: 'Metro & Auto Commute',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tx_prev_recharge',
        userId: uid,
        type: 'recharge',
        amountMinor: 29900,
        transactionDate: addDaysISO(today, -25),
        transactionTime: '10:05',
        categoryId: 'cat_recharge',
        accountId: 'acc_hdfc',
        description: 'Jio Prepaid — Personal Mobile',
        linkedEntityType: 'recharge',
        linkedEntityId: 'rch_1',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Transfer between own accounts (excluded from income/expense)
      {
        id: 'tx_transfer_1',
        userId: uid,
        type: 'transfer',
        amountMinor: 200000,
        transactionDate: addDaysISO(today, -3),
        transactionTime: '16:20',
        accountId: 'acc_hdfc',
        toAccountId: 'acc_sbi',
        description: 'Monthly Savings Transfer',
        notes: 'Moved surplus to SBI Savings',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Money lent (₹4,000 outstanding to Rahul Verma — ₹5,000 lent, ₹1,000 repaid)
      {
        id: 'tx_lent_1',
        userId: uid,
        type: 'lent',
        amountMinor: 500000,
        transactionDate: addDaysISO(today, -10),
        transactionTime: '14:00',
        accountId: 'acc_hdfc',
        description: 'Lent to Rahul Verma (Medical advance)',
        linkedEntityType: 'obligation',
        linkedEntityId: 'ob_recv_1',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tx_repay_in_1',
        userId: uid,
        type: 'repayment_in',
        amountMinor: 100000,
        transactionDate: addDaysISO(today, -4),
        transactionTime: '17:45',
        accountId: 'acc_hdfc',
        description: 'Partial repayment from Rahul Verma',
        linkedEntityType: 'settlement',
        linkedEntityId: 'set_1',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Money borrowed (₹800 outstanding to Priya Nair)
      {
        id: 'tx_borrow_1',
        userId: uid,
        type: 'borrowed',
        amountMinor: 80000,
        transactionDate: addDaysISO(today, -6),
        transactionTime: '12:30',
        accountId: 'acc_cash',
        description: 'Borrowed from Priya Nair (Quick split)',
        linkedEntityType: 'obligation',
        linkedEntityId: 'ob_pay_1',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Earlier income this month
      {
        id: 'tx_sal_1',
        userId: uid,
        type: 'income',
        amountMinor: 1800000,
        transactionDate: addDaysISO(today, -12),
        transactionTime: '09:00',
        categoryId: 'cat_salary',
        accountId: 'acc_hdfc',
        description: 'Monthly Retainer Payout',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Earlier shared utility bill
      {
        id: 'tx_bill_1',
        userId: uid,
        type: 'expense',
        amountMinor: 145000,
        transactionDate: addDaysISO(today, -8),
        transactionTime: '11:00',
        categoryId: 'cat_bills',
        accountId: 'acc_sbi',
        description: 'Home Electricity & Fiber Bill',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
        isFamilyShared: true,
        familyGroupId: 'fam_home',
        sharedByUserId: 'usr_fam_kavya',
        sharedByName: 'Kavya Mehta',
      },
      // Let's also record one earlier week expense for rich weekly budget history charts
      {
        id: 'tx_hist_w1',
        userId: uid,
        type: 'expense',
        amountMinor: 162000,
        transactionDate: addDaysISO(today, -14),
        transactionTime: '18:30',
        categoryId: 'cat_shopping',
        accountId: 'acc_sbi',
        description: 'Household Essentials & Linens',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'tx_hist_w2',
        userId: uid,
        type: 'expense',
        amountMinor: 228000,
        transactionDate: addDaysISO(today, -21),
        transactionTime: '15:10',
        categoryId: 'cat_travel',
        accountId: 'acc_hdfc',
        description: 'Weekend Highway Fuel & Toll',
        status: 'posted',
        createdAt: now,
        updatedAt: now,
      },
      // Re-balance opening balances below programmatically right after object literal!
    ],
    people: [
      {
        id: 'per_rahul',
        userId: uid,
        name: 'Rahul Verma',
        phone: '+91 98450 11223',
        partyType: 'friend',
        notes: 'Colleague from Bengaluru',
        createdAt: now,
      },
      {
        id: 'per_priya',
        userId: uid,
        name: 'Priya Nair',
        phone: '+91 99001 44556',
        partyType: 'friend',
        notes: 'Dinner & group splits',
        createdAt: now,
      },
      {
        id: 'per_sharma_store',
        userId: uid,
        name: 'Sharma Provision Store',
        phone: '+91 98200 77889',
        partyType: 'shop',
        notes: 'Monthly neighborhood grocery khata',
        createdAt: now,
      },
      {
        id: 'per_apex_water',
        userId: uid,
        name: 'Apex Purified Water',
        phone: '+91 97400 22334',
        partyType: 'supplier',
        notes: 'Can delivery on Tuesdays & Fridays',
        createdAt: now,
      },
    ],
    obligations: [
      {
        id: 'ob_recv_1',
        userId: uid,
        kind: 'receivable',
        partyId: 'per_rahul',
        purpose: 'Medical advance',
        originalAmountMinor: 500000,
        outstandingAmountMinor: 400000, // ₹4,000 to receive
        issueDate: addDaysISO(today, -10),
        dueDate: addDaysISO(today, 5),
        notes: 'Promised balance settlement after salary credit',
        linkedTransactionId: 'tx_lent_1',
        status: 'partial',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ob_pay_1',
        userId: uid,
        kind: 'payable',
        partyId: 'per_priya',
        purpose: 'Quick dinner split',
        originalAmountMinor: 80000,
        outstandingAmountMinor: 80000, // ₹800 payable
        issueDate: addDaysISO(today, -6),
        dueDate: addDaysISO(today, 2),
        linkedTransactionId: 'tx_borrow_1',
        status: 'unsettled',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ob_shop_1',
        userId: uid,
        kind: 'pending_payment',
        partyId: 'per_sharma_store',
        purpose: 'Monthly grocery balance',
        originalAmountMinor: 100000,
        outstandingAmountMinor: 100000, // ₹1,000 pending shop payment -> Total To Pay = ₹1,800!
        issueDate: addDaysISO(today, -15),
        dueDate: addDaysISO(today, -1), // Derived: Overdue!
        notes: 'Collect printed bill when settling',
        status: 'unsettled',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ob_shop_2',
        userId: uid,
        kind: 'pending_payment',
        partyId: 'per_apex_water',
        purpose: '4x 20L Water Cans',
        originalAmountMinor: 24000,
        outstandingAmountMinor: 0,
        issueDate: addDaysISO(today, -20),
        dueDate: addDaysISO(today, -14),
        status: 'settled',
        createdAt: now,
        updatedAt: now,
      },
    ],
    settlements: [
      {
        id: 'set_1',
        obligationId: 'ob_recv_1',
        amountMinor: 100000,
        date: addDaysISO(today, -4),
        accountId: 'acc_hdfc',
        notes: 'UPI partial repayment',
        linkedTransactionId: 'tx_repay_in_1',
        createdAt: now,
      },
    ],
    recharges: [
      {
        id: 'rch_1',
        userId: uid,
        mobileAlias: 'Personal Primary',
        number: '98450 88210',
        operator: 'Jio',
        amountMinor: 29900,
        rechargeDate: addDaysISO(today, -25),
        validityDays: 28,
        validityEnd: addDaysISO(today, 3),
        status: 'paid',
        accountId: 'acc_hdfc',
        linkedTransactionId: 'tx_prev_recharge',
        notes: '2GB/day 28-day pack',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rch_2',
        userId: uid,
        mobileAlias: 'Parents Home SIM',
        number: '98450 55412',
        operator: 'Airtel',
        amountMinor: 34900,
        rechargeDate: addDaysISO(today, 1),
        validityDays: 28,
        validityEnd: addDaysISO(today, 29),
        status: 'planned',
        accountId: 'acc_hdfc',
        notes: 'Renew before Sunday evening',
        createdAt: now,
        updatedAt: now,
      },
    ],
    reminders: [
      {
        id: 'rem_1',
        userId: uid,
        title: 'Settle Sharma Store grocery bill (₹1,000)',
        description: 'Monthly khata balance due',
        dueAt: `${today}T18:00`,
        repeatRule: 'monthly',
        linkedRecordType: 'obligation',
        linkedRecordId: 'ob_shop_1',
        status: 'active',
        notifyBrowser: true,
        createdAt: now,
      },
      {
        id: 'rem_2',
        userId: uid,
        title: 'Review today’s expenses & cash count',
        description: 'Daily reconciliation reminder',
        dueAt: `${today}T20:30`,
        repeatRule: 'daily',
        linkedRecordType: 'custom',
        status: 'active',
        notifyBrowser: true,
        createdAt: now,
      },
      {
        id: 'rem_3',
        userId: uid,
        title: 'Jio prepaid plan expiring in 3 days',
        description: 'Personal Primary (98450 88210)',
        dueAt: `${addDaysISO(today, 2)}T10:00`,
        repeatRule: 'none',
        linkedRecordType: 'recharge',
        linkedRecordId: 'rch_1',
        status: 'active',
        notifyBrowser: false,
        createdAt: now,
      },
      {
        id: 'rem_4',
        userId: uid,
        title: 'Follow up with Rahul on ₹4,000 receivable',
        dueAt: `${addDaysISO(today, 5)}T11:00`,
        repeatRule: 'none',
        linkedRecordType: 'obligation',
        linkedRecordId: 'ob_recv_1',
        status: 'active',
        notifyBrowser: false,
        createdAt: now,
      },
    ],
    budget: {
      overallLimitMinor: 200000, // ₹2,000/week matching FRD Section 16.2 example
      effectiveDate: addDaysISO(today, -28),
      history: [
        { effectiveDate: addDaysISO(today, -60), overallLimitMinor: 180000 },
        { effectiveDate: addDaysISO(today, -28), overallLimitMinor: 200000 },
      ],
      categoryLimits: {
        cat_food: 60000,
        cat_groceries: 80000,
        cat_travel: 40000,
      },
      includeLendingInBudget: false,
    },
    backupLogs: [
      {
        id: 'bkp_1',
        userId: uid,
        provider: 'local_json',
        fileName: 'money-tracker-backup-sample.json',
        createdAt: addDaysISO(today, -2) + 'T21:15:00.000Z',
        sizeBytes: 18420,
        status: 'success',
        schemaVersion: SCHEMA_VERSION,
      },
    ],
    familyGroups: [
      {
        id: 'fam_home',
        ownerUserId: uid,
        name: 'Home Household',
        status: 'active',
        sharingMode: 'selected_categories',
        sharedCategoryIds: ['cat_groceries', 'cat_bills'],
        sharedFromDate: addDaysISO(today, -30),
        createdAt: now,
      },
    ],
    familyMembers: [
      {
        id: 'mem_owner',
        groupId: 'fam_home',
        userId: uid,
        displayName: profile.displayName,
        email: profile.email,
        role: 'owner',
        permission: 'manage',
        invitationStatus: 'accepted',
        invitedAt: addDaysISO(today, -20) + 'T10:00:00.000Z',
        joinedAt: addDaysISO(today, -20) + 'T10:00:00.000Z',
      },
      {
        id: 'mem_kavya',
        groupId: 'fam_home',
        userId: 'usr_fam_kavya',
        displayName: 'Kavya Mehta',
        email: 'kavya.mehta@example.com',
        role: 'member',
        permission: 'add_expense',
        invitationStatus: 'accepted',
        invitedAt: addDaysISO(today, -18) + 'T14:00:00.000Z',
        joinedAt: addDaysISO(today, -18) + 'T15:10:00.000Z',
      },
      {
        id: 'mem_rohan',
        groupId: 'fam_home',
        userId: 'usr_fam_rohan',
        displayName: 'Rohan Mehta',
        email: 'rohan.mehta@example.com',
        role: 'member',
        permission: 'view_only',
        invitationStatus: 'accepted',
        invitedAt: addDaysISO(today, -10) + 'T09:00:00.000Z',
        joinedAt: addDaysISO(today, -10) + 'T11:30:00.000Z',
      },
    ],
    sharedRecords: [
      {
        id: 'shr_1',
        groupId: 'fam_home',
        recordType: 'transaction',
        recordId: 'tx_today_exp_1',
        sharedBy: uid,
        sharedAt: now,
        sharingScope: 'group',
        active: true,
      },
      {
        id: 'shr_2',
        groupId: 'fam_home',
        recordType: 'transaction',
        recordId: 'tx_bill_1',
        sharedBy: 'usr_fam_kavya',
        sharedAt: addDaysISO(today, -8) + 'T11:05:00.000Z',
        sharingScope: 'group',
        active: true,
      },
    ],
    sharingAuditLogs: [
      {
        id: 'sa_1',
        groupId: 'fam_home',
        actorUserId: uid,
        actorName: profile.displayName,
        action: 'Created family group',
        target: 'Home Household (Selected Categories: Groceries, Bills)',
        timestamp: addDaysISO(today, -20) + 'T10:00:00.000Z',
      },
      {
        id: 'sa_2',
        groupId: 'fam_home',
        actorUserId: uid,
        actorName: profile.displayName,
        action: 'Member accepted invite',
        target: 'Kavya Mehta (Add Shared Expense)',
        timestamp: addDaysISO(today, -18) + 'T15:10:00.000Z',
      },
      {
        id: 'sa_3',
        groupId: 'fam_home',
        actorUserId: 'usr_fam_kavya',
        actorName: 'Kavya Mehta',
        action: 'Added shared expense',
        target: 'Home Electricity & Fiber Bill — ₹1,450',
        timestamp: addDaysISO(today, -8) + 'T11:05:00.000Z',
      },
    ],
    auditLogs: [
      {
        id: 'aud_1',
        action: 'Seeded Demo Workspace',
        entityType: 'system',
        entityId: 'demo',
        summary: 'Loaded illustrative INR ledger matching FRD Appendix A.',
        timestamp: now,
      },
    ],
    activeFamilyViewerId: uid,
  };
}

// Compute exact opening balances so the demo account totals match FRD Appendix A precisely:
// Cash-in-Hand = ₹2,400 (240000), HDFC = ₹21,200 (2120000), SBI = ₹7,300 (730000) -> Total Bank = ₹28,500
export function createCalibratedDemoState(profileOverrides?: Partial<UserProfile>): AppStateData {
  const state = createDemoState(profileOverrides);
  const targets: Record<string, number> = {
    acc_cash: 240000,
    acc_hdfc: 2120000,
    acc_sbi: 730000,
  };

  for (const acc of state.accounts) {
    let delta = 0;
    for (const tx of state.transactions) {
      if (tx.status !== 'posted') continue;
      if (['expense', 'lent', 'repayment_out', 'settlement_out', 'recharge'].includes(tx.type) && tx.accountId === acc.id) {
        delta -= tx.amountMinor;
      } else if (['income', 'borrowed', 'repayment_in'].includes(tx.type) && tx.accountId === acc.id) {
        delta += tx.amountMinor;
      } else if (tx.type === 'transfer') {
        if (tx.accountId === acc.id) delta -= tx.amountMinor;
        if (tx.toAccountId === acc.id) delta += tx.amountMinor;
      }
    }
    acc.openingBalanceMinor = (targets[acc.id] ?? 0) - delta;
  }

  return state;
}
