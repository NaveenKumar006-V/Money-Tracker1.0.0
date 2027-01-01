import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  History,
  Landmark,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { Account } from '../types/models';
import { formatDateDisplay, getTodayISO } from '../utils/date';
import { TRANSACTION_LABELS } from '../utils/ledger';
import { formatMoney, minorToInputString, parseToMinor, safeAdd } from '../utils/money';

interface AccountsViewProps {
  onOpenTransfer: () => void;
}

export function AccountsView({ onOpenTransfer }: AccountsViewProps) {
  const { data, balances, addAccount, reconcileAccount } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<'cash' | 'bank'>('bank');
  const [bankName, setBankName] = useState('');
  const [last4, setLast4] = useState('');
  const [opening, setOpening] = useState('0');
  const [allowOverdraft, setAllowOverdraft] = useState(false);
  const [formErr, setFormErr] = useState('');

  // FR-126 Reconciliation modal state
  const [reconciling, setReconciling] = useState<Account | null>(null);
  const [actualBal, setActualBal] = useState('');
  const [reason, setReason] = useState('Bank statement reconciliation');
  const [recDate, setRecDate] = useState(getTodayISO());

  // History modal
  const [historyAcc, setHistoryAcc] = useState<Account | null>(null);

  const historyList = useMemo(() => {
    if (!data || !historyAcc) return [];
    return data.transactions
      .filter((t) => t.status === 'posted' && (t.accountId === historyAcc.id || t.toAccountId === historyAcc.id))
      .sort((a, b) => `${b.transactionDate}T${b.transactionTime}`.localeCompare(`${a.transactionDate}T${a.transactionTime}`));
  }, [data, historyAcc]);

  if (!data) return null;
  const currency = data.profile.currency;

  const totalCash = data.accounts
    .filter((a) => a.active && a.type === 'cash')
    .reduce((sum, a) => safeAdd(sum, balances[a.id] ?? 0), 0);
  const totalBank = data.accounts
    .filter((a) => a.active && a.type === 'bank')
    .reduce((sum, a) => safeAdd(sum, balances[a.id] ?? 0), 0);

  const handleAddAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const openingMinor = parseToMinor(opening || '0', currency, true);
    if (!name.trim()) {
      setFormErr('Account name is required.');
      return;
    }
    if (openingMinor === null) {
      setFormErr('Enter a valid opening balance.');
      return;
    }
    addAccount({
      name: name.trim(),
      type,
      bankName: type === 'bank' ? bankName.trim() || undefined : undefined,
      accountLast4: type === 'bank' ? last4.trim().slice(-4) || undefined : undefined,
      openingBalanceMinor: openingMinor,
      active: true,
      allowOverdraft,
    });
    setName('');
    setBankName('');
    setLast4('');
    setOpening('0');
    setAllowOverdraft(false);
    setAddOpen(false);
  };

  const handleReconcile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reconciling) return;
    const actualMinor = parseToMinor(actualBal, currency, true);
    if (actualMinor === null) {
      setFormErr('Enter a valid actual balance.');
      return;
    }
    reconcileAccount(reconciling.id, actualMinor, reason.trim() || 'Manual balance correction', recDate);
    setReconciling(null);
  };

  const currentRecBal = reconciling ? balances[reconciling.id] ?? 0 : 0;
  const previewActual = reconciling ? parseToMinor(actualBal, currency, true) : null;
  const previewDelta = previewActual !== null ? previewActual - currentRecBal : null;

  return (
    <div className="stack-lg">
      {/* Royal Summary Hero Card */}
      <section className="card card-royal">
        <div className="row-between">
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--gold-400)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
              Total Available Balance
            </div>
            <div className="font-display tabular-nums" style={{ fontSize: '2.2rem', fontWeight: 700, marginTop: 4 }}>
              {formatMoney(safeAdd(totalCash, totalBank), currency)}
            </div>
            <div style={{ fontSize: '0.84rem', color: 'rgba(226,232,240,0.8)', marginTop: 6 }}>
              Cash-in-Hand: <strong>{formatMoney(totalCash, currency)}</strong> &nbsp;•&nbsp; Bank Accounts:{' '}
              <strong>{formatMoney(totalBank, currency)}</strong>
            </div>
          </div>
          <div className="row-wrap">
            <button type="button" className="btn btn-secondary" onClick={onOpenTransfer}>
              <ArrowLeftRight size={16} /> Transfer Money
            </button>
            <button type="button" className="btn btn-gold" onClick={() => { setFormErr(''); setAddOpen(true); }}>
              <Plus size={16} /> Add Account
            </button>
          </div>
        </div>
      </section>

      {/* Account Cards Grid */}
      <div className="grid-3">
        {data.accounts.map((acc) => {
          const bal = balances[acc.id] ?? 0;
          return (
            <section key={acc.id} className="card stack-md">
              <div className="row-between">
                <div className="item-row-left">
                  <span className={`kpi-icon ${acc.type === 'cash' ? 'gold' : 'navy'}`}>
                    {acc.type === 'cash' ? <Wallet size={19} /> : <Landmark size={19} />}
                  </span>
                  <div>
                    <div className="card-title">{acc.name}</div>
                    <div className="form-hint">
                      {acc.type === 'cash' ? 'Cash-in-Hand' : `${acc.bankName || 'Bank'}${acc.accountLast4 ? ` ••${acc.accountLast4}` : ''}`}
                    </div>
                  </div>
                </div>
                <span className={`badge ${acc.type === 'cash' ? 'badge-gold' : 'badge-navy'}`}>
                  {acc.type === 'cash' ? 'Cash' : 'Bank'}
                </span>
              </div>

              <div>
                <div className="form-hint">Current Balance</div>
                <div className={`kpi-value tabular-nums ${bal < 0 ? 'negative' : ''}`} style={{ fontSize: '1.6rem' }}>
                  {formatMoney(bal, currency)}
                </div>
                <div className="form-hint" style={{ marginTop: 4 }}>
                  Opening: {formatMoney(acc.openingBalanceMinor, currency)}
                  {acc.allowOverdraft && ' • Overdraft enabled'}
                </div>
              </div>

              <div className="row-wrap" style={{ marginTop: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setFormErr('');
                    setReconciling(acc);
                    setActualBal(minorToInputString(bal, currency));
                    setReason('Cash count / bank statement reconciliation');
                    setRecDate(getTodayISO());
                  }}
                >
                  <Scale size={14} /> Correct Balance
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setHistoryAcc(acc)}
                >
                  <History size={14} /> History
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {/* Balance Formula Callout (FRD Section 15.2) */}
      <div className="alert alert-info">
        <Scale size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Automatic Balance Formula (FR-120–126):</strong>{' '}
          <code>current balance = opening balance + posted inflows − posted outflows + adjustments</code>. Internal transfers move
          money between your accounts without changing Income, Expenses, or Weekly Budget totals. Use{' '}
          <strong>Correct Balance</strong> to create an auditable reconciliation adjustment without silently editing history.
        </div>
      </div>

      {/* Add Account Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Cash or Bank Account"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" form="add-acc-form" className="btn btn-primary">Save Account</button>
          </>
        }
      >
        <form id="add-acc-form" onSubmit={handleAddAccount} className="stack-md">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="acc-name">Account Name *</label>
              <input id="acc-name" className="input" placeholder="e.g., ICICI Savings" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="acc-type">Account Type</label>
              <select id="acc-type" className="select" value={type} onChange={(e) => setType(e.target.value as 'cash' | 'bank')}>
                <option value="bank">Bank Account</option>
                <option value="cash">Cash-in-Hand</option>
              </select>
            </div>
            {type === 'bank' && (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor="acc-bank">Bank Name</label>
                  <input id="acc-bank" className="input" placeholder="e.g., ICICI Bank" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="acc-last4">Last 4 Digits (optional)</label>
                  <input id="acc-last4" className="input" maxLength={4} placeholder="1234" value={last4} onChange={(e) => setLast4(e.target.value)} />
                </div>
              </>
            )}
            <div className="form-field full">
              <label className="form-label" htmlFor="acc-open">Opening Balance ({currency})</label>
              <input id="acc-open" className="input tabular-nums" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} />
            </div>
            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.86rem' }}>
                <input type="checkbox" checked={allowOverdraft} onChange={(e) => setAllowOverdraft(e.target.checked)} />
                <span>Allow overdraft / negative balance on this account (FR-125)</span>
              </label>
            </div>
          </div>
          {formErr && <div className="alert alert-danger">{formErr}</div>}
        </form>
      </Modal>

      {/* Reconcile / Correct Balance Modal (FR-126) */}
      <Modal
        open={Boolean(reconciling)}
        onClose={() => setReconciling(null)}
        title={reconciling ? `Reconcile Balance — ${reconciling.name}` : 'Reconcile Balance'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReconciling(null)}>Cancel</button>
            <button type="submit" form="rec-form" className="btn btn-primary" disabled={previewDelta === null || previewDelta === 0}>
              Post Adjustment Entry
            </button>
          </>
        }
      >
        {reconciling && (
          <form id="rec-form" onSubmit={handleReconcile} className="stack-md">
            <div className="alert alert-info">
              Current recorded balance: <strong>{formatMoney(currentRecBal, currency)}</strong>
            </div>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="rec-actual">Actual Counted / Statement Balance *</label>
                <input
                  id="rec-actual"
                  className="input tabular-nums"
                  inputMode="decimal"
                  value={actualBal}
                  onChange={(e) => setActualBal(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="rec-date">Adjustment Date</label>
                <input id="rec-date" type="date" className="input" value={recDate} onChange={(e) => setRecDate(e.target.value)} />
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="rec-reason">Reason for Correction *</label>
                <input
                  id="rec-reason"
                  className="input"
                  placeholder="e.g., Missed bank fee, cash recount variance"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  required
                />
              </div>
            </div>
            {previewDelta !== null && (
              <div className={`alert ${previewDelta === 0 ? 'alert-success' : 'alert-warn'}`}>
                {previewDelta === 0 ? (
                  <span>Balance already matches actual count. No adjustment required.</span>
                ) : (
                  <span>
                    Calculated Adjustment Entry:{' '}
                    <strong>{formatMoney(previewDelta, currency, { showSign: true })}</strong>. Previous ledger history remains
                    completely intact.
                  </span>
                )}
              </div>
            )}
            {formErr && <div className="alert alert-danger">{formErr}</div>}
          </form>
        )}
      </Modal>

      {/* Account History Modal */}
      <Modal
        open={Boolean(historyAcc)}
        onClose={() => setHistoryAcc(null)}
        title={historyAcc ? `Account History — ${historyAcc.name}` : 'Account History'}
        size="lg"
        footer={<button type="button" className="btn btn-primary" onClick={() => setHistoryAcc(null)}>Close</button>}
      >
        {historyAcc && (
          <div className="stack-sm">
            {historyList.length === 0 ? (
              <p className="text-muted">No posted entries for this account yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Description</th>
                      <th>Type</th>
                      <th className="text-right">Effect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyList.map((tx) => {
                      const isIn =
                        tx.type === 'income' ||
                        tx.type === 'borrowed' ||
                        tx.type === 'repayment_in' ||
                        (tx.type === 'transfer' && tx.toAccountId === historyAcc.id);
                      const isAdj = tx.type === 'adjustment';
                      return (
                        <tr key={tx.id}>
                          <td>{formatDateDisplay(tx.transactionDate, data.profile.dateFormat)}</td>
                          <td>{tx.description}</td>
                          <td><span className="badge badge-slate">{TRANSACTION_LABELS[tx.type]}</span></td>
                          <td className={`text-right tabular-nums ${isAdj ? '' : isIn ? 'text-positive' : 'text-negative'}`}>
                            {isAdj
                              ? formatMoney(tx.amountMinor, currency, { showSign: true })
                              : `${isIn ? '+' : '−'}${formatMoney(Math.abs(tx.amountMinor), currency)}`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
