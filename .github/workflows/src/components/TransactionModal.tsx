import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Paperclip, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Transaction, TransactionType } from '../types/models';
import { getNowTimeHHMM, getTodayISO } from '../utils/date';
import { computeWeeklyBudgetSnapshot, isBalanceNegativeAfterOutflow } from '../utils/ledger';
import { formatMoney, minorToInputString, parseToMinor, safeAdd } from '../utils/money';
import { Modal } from './Modal';

type EditableKind = 'expense' | 'income' | 'profit' | 'transfer';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  defaultType?: EditableKind;
  editing?: Transaction | null;
}

export function TransactionModal({ open, onClose, defaultType = 'expense', editing }: TransactionModalProps) {
  const { data, balances, addTransaction, updateTransaction, pushToast } = useApp();

  const [kind, setKind] = useState<EditableKind>(defaultType);
  const [amount, setAmount] = useState('');
  const [revenue, setRevenue] = useState('');
  const [cost, setCost] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState(getNowTimeHHMM());
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>();
  const [receiptName, setReceiptName] = useState<string | undefined>();
  const [shareWithFamily, setShareWithFamily] = useState(false);
  const [error, setError] = useState('');
  const [confirmOverride, setConfirmOverride] = useState(false);

  const activeAccounts = useMemo(() => (data?.accounts ?? []).filter((a) => a.active), [data?.accounts]);
  const activeGroup = useMemo(() => data?.familyGroups.find((g) => g.status === 'active'), [data?.familyGroups]);

  useEffect(() => {
    if (!open || !data) return;
    setError('');
    setConfirmOverride(false);

    if (editing) {
      const mapped: EditableKind =
        editing.type === 'income' || editing.type === 'profit' || editing.type === 'transfer' ? editing.type : 'expense';
      setKind(mapped);
      setAmount(minorToInputString(editing.amountMinor, data.profile.currency));
      setRevenue(editing.revenueMinor !== undefined ? minorToInputString(editing.revenueMinor, data.profile.currency) : '');
      setCost(editing.costMinor !== undefined ? minorToInputString(editing.costMinor, data.profile.currency) : '');
      setDate(editing.transactionDate);
      setTime(editing.transactionTime);
      setAccountId(editing.accountId);
      setToAccountId(editing.toAccountId ?? activeAccounts.find((a) => a.id !== editing.accountId)?.id ?? '');
      setCategoryId(editing.categoryId ?? '');
      setDescription(editing.description);
      setNotes(editing.notes ?? '');
      setReceiptDataUrl(editing.receiptDataUrl);
      setReceiptName(editing.receiptName);
      setShareWithFamily(Boolean(editing.isFamilyShared));
    } else {
      setKind(defaultType);
      setAmount('');
      setRevenue('');
      setCost('');
      setDate(getTodayISO());
      setTime(getNowTimeHHMM());
      const firstAcc = activeAccounts[0]?.id ?? '';
      const secondAcc = activeAccounts[1]?.id ?? '';
      setAccountId(firstAcc);
      setToAccountId(secondAcc);
      setCategoryId(
        defaultType === 'income' || defaultType === 'profit'
          ? data.categories.find((c) => c.kind === 'income')?.id ?? ''
          : data.categories.find((c) => c.kind === 'expense')?.id ?? ''
      );
      setDescription('');
      setNotes('');
      setReceiptDataUrl(undefined);
      setReceiptName(undefined);
      setShareWithFamily(false);
    }
  }, [open, editing, defaultType, data, activeAccounts]);

  const budgetSnap = useMemo(
    () =>
      data
        ? computeWeeklyBudgetSnapshot(data.transactions, data.budget, data.profile, date)
        : { start: date, end: date, limitMinor: 0, spentMinor: 0, remainingMinor: 0, pct: 0, state: 'on_track' as const, byCategory: {} },
    [data, date]
  );

  if (!data) return null;
  const currency = data.profile.currency;

  const filteredCategories = data.categories.filter((c) =>
    kind === 'income' || kind === 'profit' ? c.kind === 'income' || c.kind === 'both' : c.kind === 'expense' || c.kind === 'both'
  );

  // Live pre-save check for negative balance (FR-125) and weekly budget limit (FR-138)
  const parsedAmount =
    kind === 'profit'
      ? (() => {
          const r = parseToMinor(revenue, currency);
          const c = parseToMinor(cost || '0', currency);
          return r !== null && c !== null ? r - c : null;
        })()
      : parseToMinor(amount, currency);

  const selectedAccount = activeAccounts.find((a) => a.id === accountId);
  const currentBal = accountId ? balances[accountId] ?? 0 : 0;
  // When editing an existing expense on the same account, restore its old effect for preview
  const effectiveBal =
    editing && editing.status === 'posted' && editing.accountId === accountId && editing.type === 'expense'
      ? safeAdd(currentBal, editing.amountMinor)
      : currentBal;

  const willBeNegative =
    (kind === 'expense' || kind === 'transfer') &&
    selectedAccount &&
    parsedAmount !== null &&
    parsedAmount > 0 &&
    isBalanceNegativeAfterOutflow(selectedAccount, effectiveBal, parsedAmount);

  const projectedWeeklySpent =
    kind === 'expense' && parsedAmount !== null && parsedAmount > 0
      ? safeAdd(
          budgetSnap.spentMinor - (editing && editing.type === 'expense' && editing.transactionDate >= budgetSnap.start && editing.transactionDate <= budgetSnap.end ? editing.amountMinor : 0),
          parsedAmount
        )
      : budgetSnap.spentMinor;

  const willExceedBudget =
    kind === 'expense' &&
    budgetSnap.limitMinor > 0 &&
    parsedAmount !== null &&
    parsedAmount > 0 &&
    projectedWeeklySpent > budgetSnap.limitMinor;

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      pushToast('warning', 'Please choose a receipt image smaller than 1.2 MB for local storage.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setReceiptDataUrl(String(reader.result));
      setReceiptName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!accountId) {
      setError('Please select a cash or bank account.');
      return;
    }

    if (kind === 'transfer') {
      if (!toAccountId || toAccountId === accountId) {
        setError('Please select a different destination account for transfer.');
        return;
      }
    }

    if (kind === 'profit') {
      const rMinor = parseToMinor(revenue, currency);
      const cMinor = parseToMinor(cost || '0', currency);
      if (rMinor === null || rMinor <= 0) {
        setError('Enter a valid positive revenue amount.');
        return;
      }
      if (cMinor === null || cMinor < 0) {
        setError('Enter a valid non-negative cost amount.');
        return;
      }
      const netProfit = rMinor - cMinor;
      const payload = {
        type: 'profit' as TransactionType,
        amountMinor: netProfit,
        revenueMinor: rMinor,
        costMinor: cMinor,
        transactionDate: date,
        transactionTime: time,
        categoryId: categoryId || undefined,
        accountId,
        description: description.trim() || 'Business Profit Entry',
        notes: notes.trim() || undefined,
        receiptDataUrl,
        receiptName,
      };
      if (editing) updateTransaction(editing.id, payload);
      else addTransaction(payload);
      onClose();
      return;
    }

    const amtMinor = parseToMinor(amount, currency);
    if (amtMinor === null || amtMinor <= 0) {
      setError('Amount must be greater than zero and match currency decimal precision.');
      return;
    }

    // Negative balance guard (FR-125)
    if (willBeNegative) {
      if (data.profile.negativeBalanceMode === 'block') {
        setError(`Blocked: Insufficient balance in ${selectedAccount?.name}. Available: ${formatMoney(effectiveBal, currency)}.`);
        return;
      }
      if (!confirmOverride) {
        setError(`Warning: This will make ${selectedAccount?.name} negative. Check confirmation below to proceed.`);
        return;
      }
    }

    // Weekly budget guard (FR-138)
    if (willExceedBudget) {
      if (data.profile.budgetEnforcement === 'block' && !data.profile.budgetAllowOverride) {
        setError(`Blocked by Weekly Budget policy (${formatMoney(budgetSnap.limitMinor, currency)} limit).`);
        return;
      }
      if (data.profile.budgetEnforcement === 'block' && data.profile.budgetAllowOverride && !confirmOverride) {
        setError('This expense exceeds your weekly spending limit. Confirm override below to continue.');
        return;
      }
    }

    const payload = {
      type: kind as TransactionType,
      amountMinor: amtMinor,
      transactionDate: date,
      transactionTime: time,
      categoryId: kind === 'transfer' ? undefined : categoryId || undefined,
      accountId,
      toAccountId: kind === 'transfer' ? toAccountId : undefined,
      description:
        description.trim() ||
        (kind === 'transfer' ? 'Internal Account Transfer' : kind === 'income' ? 'Income Received' : 'Expense'),
      notes: notes.trim() || undefined,
      receiptDataUrl,
      receiptName,
      isFamilyShared: kind === 'expense' && shareWithFamily && Boolean(activeGroup) ? true : editing?.isFamilyShared,
      familyGroupId: kind === 'expense' && shareWithFamily && activeGroup ? activeGroup.id : editing?.familyGroupId,
    };

    if (editing) {
      updateTransaction(editing.id, payload);
    } else {
      addTransaction(payload);
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Transaction' : 'Add Transaction'}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form="tx-form" className="btn btn-primary">
            {editing ? 'Save Changes' : 'Save Transaction'}
          </button>
        </>
      }
    >
      <form id="tx-form" onSubmit={handleSubmit} className="stack-md">
        {!editing && (
          <div className="tabs" role="tablist" aria-label="Transaction type">
            {(
              [
                ['expense', 'Expense'],
                ['income', 'Income'],
                ['profit', 'Profit (Rev−Cost)'],
                ['transfer', 'Transfer'],
              ] as Array<[EditableKind, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                className={`tab-btn ${kind === k ? 'active' : ''}`}
                onClick={() => {
                  setKind(k);
                  setError('');
                  setConfirmOverride(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {kind === 'profit' && (
          <div className="alert alert-info">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>FRD Terminology Rule:</strong> Profit is tracked separately as <em>Revenue − Cost</em> and is not
              double-counted as cash received in account balances.
            </span>
          </div>
        )}

        <div className="form-grid">
          {kind === 'profit' ? (
            <>
              <div className="form-field">
                <label className="form-label" htmlFor="tx-rev">Revenue ({currency}) *</label>
                <input
                  id="tx-rev"
                  className="input tabular-nums"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={revenue}
                  onChange={(e) => setRevenue(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="tx-cost">Cost ({currency}) *</label>
                <input
                  id="tx-cost"
                  className="input tabular-nums"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  required
                />
              </div>
            </>
          ) : (
            <div className="form-field">
              <label className="form-label" htmlFor="tx-amount">Amount ({currency}) *</label>
              <input
                id="tx-amount"
                className="input tabular-nums"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                autoFocus
              />
            </div>
          )}

          <div className="form-field">
            <label className="form-label" htmlFor="tx-date">Date *</label>
            <input id="tx-date" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="tx-account">
              {kind === 'transfer' ? 'From Account *' : kind === 'income' ? 'Receiving Account *' : 'Payment Account *'}
            </label>
            <select id="tx-account" className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({formatMoney(balances[acc.id] ?? 0, currency)})
                </option>
              ))}
            </select>
          </div>

          {kind === 'transfer' ? (
            <div className="form-field">
              <label className="form-label" htmlFor="tx-to-account">To Account *</label>
              <select
                id="tx-to-account"
                className="select"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                required
              >
                {activeAccounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({formatMoney(balances[acc.id] ?? 0, currency)})
                    </option>
                  ))}
              </select>
            </div>
          ) : (
            <div className="form-field">
              <label className="form-label" htmlFor="tx-category">Category</label>
              <select id="tx-category" className="select" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Uncategorized</option>
                {filteredCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-field full">
            <label className="form-label" htmlFor="tx-desc">Description</label>
            <input
              id="tx-desc"
              className="input"
              placeholder={
                kind === 'expense'
                  ? 'e.g., Fresh groceries, metro fare, restaurant bill'
                  : kind === 'income'
                  ? 'e.g., Salary credit, freelance milestone'
                  : kind === 'profit'
                  ? 'e.g., Product sale batch profit'
                  : 'e.g., Cash deposit or savings transfer'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="tx-time">Time</label>
            <input id="tx-time" type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>

          <div className="form-field">
            <label className="form-label" htmlFor="tx-receipt">Receipt Photo (optional)</label>
            <div className="row-wrap" style={{ gap: 6 }}>
              <label className="btn btn-secondary btn-sm" htmlFor="tx-receipt" style={{ cursor: 'pointer' }}>
                <Paperclip size={14} />
                <span>{receiptName ? 'Change File' : 'Attach'}</span>
              </label>
              <input id="tx-receipt" type="file" accept="image/*" onChange={handleReceiptChange} style={{ display: 'none' }} />
              {receiptName && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setReceiptDataUrl(undefined);
                    setReceiptName(undefined);
                  }}
                >
                  <Trash2 size={13} /> {receiptName.slice(0, 14)}
                </button>
              )}
            </div>
          </div>

          <div className="form-field full">
            <label className="form-label" htmlFor="tx-notes">Notes</label>
            <textarea
              id="tx-notes"
              className="textarea"
              placeholder="Optional reference number, vendor note, or remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {kind === 'expense' && activeGroup && (
            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={shareWithFamily} onChange={(e) => setShareWithFamily(e.target.checked)} />
                <span>
                  Share with family group <strong>{activeGroup.name}</strong> (FR-142)
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Live Negative Balance Alert (FR-125) */}
        {willBeNegative && (
          <div className={`alert ${data.profile.negativeBalanceMode === 'block' ? 'alert-danger' : 'alert-warn'}`}>
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Negative Balance Alert:</strong> Available in {selectedAccount?.name} is{' '}
              {formatMoney(effectiveBal, currency)}. Resulting balance will be{' '}
              <strong>{formatMoney(effectiveBal - (parsedAmount ?? 0), currency)}</strong>.
            </div>
          </div>
        )}

        {/* Live Weekly Budget Alert (FR-134 / FR-135 / FR-138) */}
        {willExceedBudget && (
          <div className={`alert ${data.profile.budgetEnforcement === 'block' ? 'alert-danger' : 'alert-warn'}`}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Weekly Budget Exceeded:</strong> Limit is {formatMoney(budgetSnap.limitMinor, currency)}. This entry brings
              weekly spending to <strong>{formatMoney(projectedWeeklySpent, currency)}</strong> (overspent by{' '}
              {formatMoney(projectedWeeklySpent - budgetSnap.limitMinor, currency)}).
            </div>
          </div>
        )}

        {((willBeNegative && data.profile.negativeBalanceMode === 'warn') ||
          (willExceedBudget && data.profile.budgetEnforcement === 'block' && data.profile.budgetAllowOverride)) && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', fontWeight: 600, color: '#78350f', cursor: 'pointer' }}>
            <input type="checkbox" checked={confirmOverride} onChange={(e) => setConfirmOverride(e.target.checked)} />
            <span>I understand the warning and confirm saving this transaction.</span>
          </label>
        )}

        {error && <div className="alert alert-danger">{error}</div>}
      </form>
    </Modal>
  );
}
