export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'AED' | 'JPY';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  name: string;
  minorUnits: number; // 2 for paise/cents, 0 for JPY
  locale: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', minorUnits: 2, locale: 'en-IN' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', minorUnits: 2, locale: 'en-US' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', minorUnits: 2, locale: 'de-DE' },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', minorUnits: 2, locale: 'en-GB' },
  AED: { code: 'AED', symbol: 'AED ', name: 'UAE Dirham', minorUnits: 2, locale: 'en-AE' },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', minorUnits: 0, locale: 'ja-JP' },
};

export type NavRoute =
  | 'dashboard'
  | 'transactions'
  | 'accounts'
  | 'budget'
  | 'people'
  | 'payments'
  | 'recharges'
  | 'reminders'
  | 'reports'
  | 'family'
  | 'settings';

export type TransactionType =
  | 'expense'
  | 'income'
  | 'profit'
  | 'transfer'
  | 'lent'
  | 'borrowed'
  | 'repayment_in'
  | 'repayment_out'
  | 'settlement_out'
  | 'recharge'
  | 'adjustment';

export type ObligationKind = 'receivable' | 'payable' | 'pending_payment';
export type PartyType = 'friend' | 'family' | 'shop' | 'supplier' | 'service' | 'other';
export type RechargeStatus = 'planned' | 'paid' | 'cancelled';
export type ReminderRepeat = 'none' | 'daily' | 'weekly' | 'monthly';
export type ReminderStatus = 'active' | 'snoozed' | 'completed';
export type BudgetEnforcement = 'warn' | 'block';
export type DateFormatStyle = 'DD MMM YYYY' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type WeekStartDay = 'monday' | 'sunday';

export interface UserProfile {
  userId: string;
  authMode: 'local' | 'google';
  googleSub?: string;
  email: string;
  displayName: string;
  currency: CurrencyCode;
  timezone: string;
  dateFormat: DateFormatStyle;
  weekStartDay: WeekStartDay;
  budgetAlertWarnPct: number;
  budgetAlertLimitPct: number;
  budgetEnforcement: BudgetEnforcement;
  budgetAllowOverride: boolean;
  negativeBalanceMode: 'warn' | 'block';
  dailySummaryTime: string; // HH:mm
  browserNotifications: boolean;
  backupSchedule: 'manual' | 'daily' | 'weekly';
  driveConnected: boolean;
  driveEmail?: string;
  lastBackupAt?: string;
  isDemoSeeded?: boolean;
}

export interface Account {
  id: string;
  userId: string;
  name: string;
  type: 'cash' | 'bank';
  bankName?: string;
  accountLast4?: string;
  openingBalanceMinor: number;
  active: boolean;
  allowOverdraft: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income' | 'both';
  color: string;
  icon: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  /** Always stored in integer minor units. Positive except for 'adjustment', which is signed delta. */
  amountMinor: number;
  /** Optional business/profit breakdown (FR-032). Not double-counted into cash balances. */
  revenueMinor?: number;
  costMinor?: number;
  transactionDate: string; // YYYY-MM-DD
  transactionTime: string; // HH:mm
  categoryId?: string;
  accountId: string;
  toAccountId?: string; // for transfers
  description: string;
  notes?: string;
  receiptDataUrl?: string;
  receiptName?: string;
  linkedEntityType?: 'obligation' | 'settlement' | 'recharge' | 'reconciliation';
  linkedEntityId?: string;
  status: 'posted' | 'deleted';
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
  isFamilyShared?: boolean;
  familyGroupId?: string;
  sharedByUserId?: string;
  sharedByName?: string;
}

export interface Person {
  id: string;
  userId: string;
  name: string;
  phone?: string;
  partyType: PartyType;
  notes?: string;
  createdAt: string;
}

export interface Obligation {
  id: string;
  userId: string;
  kind: ObligationKind;
  partyId: string;
  purpose: string;
  originalAmountMinor: number;
  outstandingAmountMinor: number;
  issueDate: string;
  dueDate: string;
  notes?: string;
  linkedTransactionId?: string;
  status: 'unsettled' | 'partial' | 'settled';
  deleted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Settlement {
  id: string;
  obligationId: string;
  amountMinor: number;
  date: string;
  accountId: string;
  notes?: string;
  linkedTransactionId: string;
  createdAt: string;
}

export interface Recharge {
  id: string;
  userId: string;
  mobileAlias: string;
  number?: string;
  operator: string;
  amountMinor: number;
  rechargeDate: string;
  validityDays: number;
  validityEnd: string;
  status: RechargeStatus;
  accountId: string;
  linkedTransactionId?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Reminder {
  id: string;
  userId: string;
  title: string;
  description?: string;
  dueAt: string; // YYYY-MM-DDTHH:mm
  repeatRule: ReminderRepeat;
  linkedRecordType?: 'obligation' | 'recharge' | 'recurring_income' | 'custom';
  linkedRecordId?: string;
  status: ReminderStatus;
  snoozedUntil?: string;
  notifyBrowser: boolean;
  createdAt: string;
}

export interface WeeklyBudgetHistoryEntry {
  effectiveDate: string;
  overallLimitMinor: number;
}

export interface WeeklyBudgetConfig {
  overallLimitMinor: number;
  effectiveDate: string;
  history: WeeklyBudgetHistoryEntry[];
  categoryLimits: Record<string, number>; // categoryId -> minor units
  includeLendingInBudget: boolean;
}

export interface BackupLog {
  id: string;
  userId: string;
  provider: 'local_json' | 'google_drive';
  driveFileId?: string;
  fileName: string;
  createdAt: string;
  sizeBytes: number;
  status: 'success' | 'failed';
  schemaVersion: string;
  errorMessage?: string;
}

export interface FamilyGroup {
  id: string;
  ownerUserId: string;
  name: string;
  status: 'active' | 'archived';
  sharingMode: 'all_expenses' | 'selected_categories' | 'manual';
  sharedCategoryIds: string[];
  sharedFromDate?: string;
  createdAt: string;
}

export interface FamilyMembership {
  id: string;
  groupId: string;
  userId: string;
  displayName: string;
  email: string;
  role: 'owner' | 'member';
  permission: 'manage' | 'add_expense' | 'view_only';
  invitationStatus: 'pending' | 'accepted' | 'revoked';
  joinedAt?: string;
  revokedAt?: string;
  invitedAt: string;
}

export interface SharedRecord {
  id: string;
  groupId: string;
  recordType: 'transaction' | 'category';
  recordId: string;
  sharedBy: string;
  sharedAt: string;
  sharingScope: 'group';
  active: boolean;
}

export interface SharingAuditLog {
  id: string;
  groupId: string;
  actorUserId: string;
  actorName: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  timestamp: string;
}

export interface AppStateData {
  schemaVersion: string;
  profile: UserProfile;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  people: Person[];
  obligations: Obligation[];
  settlements: Settlement[];
  recharges: Recharge[];
  reminders: Reminder[];
  budget: WeeklyBudgetConfig;
  backupLogs: BackupLog[];
  familyGroups: FamilyGroup[];
  familyMembers: FamilyMembership[];
  sharedRecords: SharedRecord[];
  sharingAuditLogs: SharingAuditLog[];
  auditLogs: AuditEntry[];
  /** Simulated active member id in Family Sharing view (for testing View Only vs Add Expense permissions). */
  activeFamilyViewerId?: string;
}
