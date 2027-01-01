import type {
  Account,
  Obligation,
  Recharge,
  Reminder,
  Transaction,
  TransactionType,
  UserProfile,
  WeeklyBudgetConfig,
} from '../types/models';
import { addDaysISO, getTodayISO, getWeekBounds } from './date';
import { percentOf, safeAdd, safeSub } from './money';

export const TRANSACTION_LABELS: Record<TransactionType, string> = {
  expense: 'Expense',
  income: 'Income',
  profit: 'Business Profit',
  transfer: 'Account Transfer',
  lent: 'Money Given (Lent)',
  borrowed: 'Money Received (Borrowed)',
  repayment_in: 'Repayment Received',
  repayment_out: 'Repayment Paid',
  settlement_out: 'Payment Settlement',
  recharge: 'Mobile Recharge',
  adjustment: 'Balance Adjustment',
};

/**
 * Computes account balance strictly from opening balance + posted inflows - posted outflows + adjustments.
 * FRD Section 15.2: Transfers move funds between accounts without changing income/expense totals.
 */
export function computeAccountBalance(account: Account, transactions: Transaction[]): number {
  let balance = account.openingBalanceMinor;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    const amt = tx.amountMinor;

    switch (tx.type) {
      case 'expense':
      case 'lent':
      case 'repayment_out':
      case 'settlement_out':
      case 'recharge':
        if (tx.accountId === account.id) balance = safeSub(balance, amt);
        break;

      case 'income':
      case 'borrowed':
      case 'repayment_in':
        if (tx.accountId === account.id) balance = safeAdd(balance, amt);
        break;

      case 'transfer':
        if (tx.accountId === account.id) balance = safeSub(balance, amt);
        if (tx.toAccountId === account.id) balance = safeAdd(balance, amt);
        break;

      case 'adjustment':
        // Signed delta: positive increases balance, negative reduces balance.
        if (tx.accountId === account.id) balance = safeAdd(balance, amt);
        break;

      case 'profit':
        // Per FR-032: Profit is revenue minus cost and is NOT double-counted as a cash receipt.
        break;
    }
  }

  return balance;
}

export function computeAllBalances(accounts: Account[], transactions: Transaction[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (const acc of accounts) {
    map[acc.id] = computeAccountBalance(acc, transactions);
  }
  return map;
}

export function isExpenseForBudget(tx: Transaction, includeLending: boolean): boolean {
  if (tx.status !== 'posted') return false;
  if (tx.type === 'expense' || tx.type === 'recharge' || tx.type === 'settlement_out') return true;
  if (includeLending && tx.type === 'lent') return true;
  return false;
}

export function isIncomeTransaction(tx: Transaction): boolean {
  return tx.status === 'posted' && tx.type === 'income';
}

export function isExpenseTransaction(tx: Transaction): boolean {
  return (
    tx.status === 'posted' &&
    (tx.type === 'expense' || tx.type === 'recharge' || tx.type === 'settlement_out')
  );
}

export function isProfitTransaction(tx: Transaction): boolean {
  return tx.status === 'posted' && tx.type === 'profit';
}

export function computePeriodSummary(
  transactions: Transaction[],
  startISO: string,
  endISO: string
): {
  incomeMinor: number;
  expenseMinor: number;
  netMinor: number;
  profitMinor: number;
  profitRevenueMinor: number;
  profitCostMinor: number;
  txCount: number;
} {
  let incomeMinor = 0;
  let expenseMinor = 0;
  let profitMinor = 0;
  let profitRevenueMinor = 0;
  let profitCostMinor = 0;
  let txCount = 0;

  for (const tx of transactions) {
    if (tx.status !== 'posted') continue;
    if (tx.transactionDate < startISO || tx.transactionDate > endISO) continue;
    txCount++;
    if (isIncomeTransaction(tx)) {
      incomeMinor = safeAdd(incomeMinor, tx.amountMinor);
    } else if (isExpenseTransaction(tx)) {
      expenseMinor = safeAdd(expenseMinor, tx.amountMinor);
    } else if (isProfitTransaction(tx)) {
      profitMinor = safeAdd(profitMinor, tx.amountMinor);
      profitRevenueMinor = safeAdd(profitRevenueMinor, tx.revenueMinor ?? tx.amountMinor);
      profitCostMinor = safeAdd(profitCostMinor, tx.costMinor ?? 0);
    }
  }

  return {
    incomeMinor,
    expenseMinor,
    netMinor: safeSub(incomeMinor, expenseMinor),
    profitMinor,
    profitRevenueMinor,
    profitCostMinor,
    txCount,
  };
}

export type DerivedObligationStatus = 'settled' | 'overdue' | 'partial' | 'unsettled';

export function getDerivedObligationStatus(
  ob: Obligation,
  todayISO: string = getTodayISO()
): DerivedObligationStatus {
  if (ob.outstandingAmountMinor <= 0) return 'settled';
  if (ob.dueDate && ob.dueDate < todayISO) return 'overdue';
  if (ob.outstandingAmountMinor < ob.originalAmountMinor) return 'partial';
  return 'unsettled';
}

export function getDerivedRechargeStatus(
  r: Recharge,
  todayISO: string = getTodayISO()
): 'planned' | 'paid' | 'cancelled' | 'overdue' {
  if (r.status === 'cancelled') return 'cancelled';
  if (r.status === 'paid') return 'paid';
  if (r.validityEnd < todayISO || r.rechargeDate < todayISO) return 'overdue';
  return 'planned';
}

export function getDerivedReminderState(
  rem: Reminder,
  todayISO: string = getTodayISO()
): 'completed' | 'overdue' | 'today' | 'upcoming' | 'snoozed' {
  if (rem.status === 'completed') return 'completed';
  if (rem.status === 'snoozed' && rem.snoozedUntil) {
    const nowStr = new Date().toISOString().slice(0, 16);
    if (rem.snoozedUntil > nowStr) return 'snoozed';
  }
  const datePart = rem.dueAt.slice(0, 10);
  if (datePart < todayISO) return 'overdue';
  if (datePart === todayISO) return 'today';
  return 'upcoming';
}

export type BudgetHealthState = 'on_track' | 'near_limit' | 'exceeded';

export interface WeeklyBudgetSnapshot {
  start: string;
  end: string;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  pct: number;
  state: BudgetHealthState;
  byCategory: Record<string, number>;
}

export function computeWeeklyBudgetSnapshot(
  transactions: Transaction[],
  budget: WeeklyBudgetConfig,
  profile: Pick<UserProfile, 'weekStartDay' | 'budgetAlertWarnPct' | 'budgetAlertLimitPct'>,
  refISO: string = getTodayISO()
): WeeklyBudgetSnapshot {
  const { start, end } = getWeekBounds(refISO, profile.weekStartDay);
  let spentMinor = 0;
  const byCategory: Record<string, number> = {};

  for (const tx of transactions) {
    if (!isExpenseForBudget(tx, budget.includeLendingInBudget)) continue;
    if (tx.transactionDate < start || tx.transactionDate > end) continue;
    spentMinor = safeAdd(spentMinor, tx.amountMinor);
    const catKey = tx.categoryId ?? 'uncategorized';
    byCategory[catKey] = safeAdd(byCategory[catKey] ?? 0, tx.amountMinor);
  }

  // Pick effective historical limit if available for that week end.
  let limitMinor = budget.overallLimitMinor;
  if (budget.history.length > 0) {
    const sorted = [...budget.history].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    const applicable = sorted.filter((h) => h.effectiveDate <= end);
    if (applicable.length > 0) {
      limitMinor = applicable[applicable.length - 1].overallLimitMinor;
    }
  }

  const remainingMinor = safeSub(limitMinor, spentMinor);
  const pct = percentOf(spentMinor, limitMinor);
  let state: BudgetHealthState = 'on_track';
  if (limitMinor > 0) {
    if (pct >= profile.budgetAlertLimitPct) state = 'exceeded';
    else if (pct >= profile.budgetAlertWarnPct) state = 'near_limit';
  }

  return { start, end, limitMinor, spentMinor, remainingMinor, pct, state, byCategory };
}

export function computeWeeklyBudgetHistory(
  transactions: Transaction[],
  budget: WeeklyBudgetConfig,
  profile: Pick<UserProfile, 'weekStartDay' | 'budgetAlertWarnPct' | 'budgetAlertLimitPct'>,
  weeksCount = 6,
  todayISO: string = getTodayISO()
): WeeklyBudgetSnapshot[] {
  const snapshots: WeeklyBudgetSnapshot[] = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    const ref = addDaysISO(todayISO, -7 * i);
    snapshots.push(computeWeeklyBudgetSnapshot(transactions, budget, profile, ref));
  }
  return snapshots;
}

export function isBalanceNegativeAfterOutflow(
  account: Account,
  currentBalanceMinor: number,
  outflowMinor: number
): boolean {
  if (account.allowOverdraft) return false;
  return safeSub(currentBalanceMinor, outflowMinor) < 0;
}

export function advanceReminderDate(dueAt: string, rule: Reminder['repeatRule']): string {
  const datePart = dueAt.slice(0, 10);
  const timePart = dueAt.includes('T') ? dueAt.split('T')[1].slice(0, 5) : '09:00';
  if (rule === 'daily') return `${addDaysISO(datePart, 1)}T${timePart}`;
  if (rule === 'weekly') return `${addDaysISO(datePart, 7)}T${timePart}`;
  if (rule === 'monthly') {
    const [y, m, d] = datePart.split('-').map(Number);
    const next = new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate()));
    const yy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, '0');
    const dd = String(next.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}T${timePart}`;
  }
  return dueAt;
}
