import React, { useState } from 'react';
import { BellPlus, CheckCircle2, Plus, Smartphone, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { RechargeStatus } from '../types/models';
import { addDaysISO, formatDateDisplay, getTodayISO } from '../utils/date';
import { getDerivedRechargeStatus } from '../utils/ledger';
import { formatMoney, parseToMinor } from '../utils/money';

const OPERATORS = ['Jio', 'Airtel', 'Vi', 'BSNL', 'ACT Fibernet', 'Other'];

export function RechargesView() {
  const { data, balances, addRecharge, updateRechargeStatus, deleteRecharge, addReminder } = useApp();
  const today = getTodayISO();

  const [addOpen, setAddOpen] = useState(false);
  const [alias, setAlias] = useState('');
  const [number, setNumber] = useState('');
  const [operator, setOperator] = useState('Jio');
  const [amount, setAmount] = useState('');
  const [rechargeDate, setRechargeDate] = useState(today);
  const [validityDays, setValidityDays] = useState(28);
  const [status, setStatus] = useState<RechargeStatus>('paid');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [createRem, setCreateRem] = useState(true);
  const [err, setErr] = useState('');

  if (!data) return null;
  const currency = data.profile.currency;
  const activeAccounts = data.accounts.filter((a) => a.active);
  const accMap = new Map(data.accounts.map((a) => [a.id, a.name]));

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    const minor = parseToMinor(amount, currency);
    if (minor === null || minor <= 0) {
      setErr('Enter a valid positive recharge amount.');
      return;
    }
    const validityEnd = addDaysISO(rechargeDate, Math.max(1, Number(validityDays) || 28));
    addRecharge({
      mobileAlias: alias.trim() || 'Mobile Line',
      number: number.trim() || undefined,
      operator,
      amountMinor: minor,
      rechargeDate,
      validityDays: Number(validityDays) || 28,
      validityEnd,
      status,
      accountId: accountId || activeAccounts[0]?.id,
      notes: notes.trim() || undefined,
    });
    if (createRem) {
      addReminder({
        title: `Recharge reminder: ${alias.trim() || operator} (${operator})`,
        description: `Plan expires on ${formatDateDisplay(validityEnd, data.profile.dateFormat)}`,
        dueAt: `${addDaysISO(validityEnd, -1)}T09:00`,
        repeatRule: 'none',
        linkedRecordType: 'recharge',
        status: 'active',
        notifyBrowser: true,
      });
    }
    setAddOpen(false);
  };

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div>
          <p className="card-subtitle" style={{ margin: 0 }}>
            Log mobile &amp; broadband recharges, plan validity, and expiry reminders. Only <strong>Paid/Completed</strong>{' '}
            recharges deduct from your account balance (FR-061).
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            setErr('');
            setAlias('');
            setNumber('');
            setAmount('');
            setRechargeDate(today);
            setValidityDays(28);
            setStatus('paid');
            setAccountId(activeAccounts[0]?.id ?? '');
            setNotes('');
            setCreateRem(true);
            setAddOpen(true);
          }}
        >
          <Plus size={15} /> Log Recharge
        </button>
      </div>

      <div className="grid-3">
        {data.recharges.length === 0 ? (
          <div className="card empty-state" style={{ gridColumn: '1 / -1' }}>
            <div className="empty-state-icon"><Smartphone size={22} /></div>
            <h4>No recharge records yet</h4>
            <p>Track prepaid validity and avoid surprise plan expirations.</p>
          </div>
        ) : (
          data.recharges.map((r) => {
            const st = getDerivedRechargeStatus(r, today);
            return (
              <section key={r.id} className="card stack-md">
                <div className="row-between">
                  <div className="item-row-left">
                    <span className="kpi-icon navy"><Smartphone size={18} /></span>
                    <div>
                      <div className="card-title">{r.mobileAlias}</div>
                      <div className="form-hint">{r.operator}{r.number ? ` • ${r.number}` : ''}</div>
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      st === 'paid' ? 'badge-green' : st === 'overdue' ? 'badge-red' : st === 'cancelled' ? 'badge-slate' : 'badge-amber'
                    }`}
                  >
                    {st === 'paid' ? 'Paid' : st === 'overdue' ? 'Overdue' : st === 'cancelled' ? 'Cancelled' : 'Planned'}
                  </span>
                </div>

                <div>
                  <div className="kpi-value tabular-nums" style={{ fontSize: '1.45rem' }}>{formatMoney(r.amountMinor, currency)}</div>
                  <div className="form-hint" style={{ marginTop: 4 }}>
                    Date: {formatDateDisplay(r.rechargeDate, data.profile.dateFormat)} • Validity: {r.validityDays}d
                  </div>
                  <div className="form-hint">
                    Expires: <strong>{formatDateDisplay(r.validityEnd, data.profile.dateFormat)}</strong> • {accMap.get(r.accountId)}
                  </div>
                </div>

                <div className="row-wrap" style={{ marginTop: 'auto' }}>
                  {r.status === 'planned' && (
                    <button type="button" className="btn btn-gold btn-sm" onClick={() => updateRechargeStatus(r.id, 'paid')}>
                      <CheckCircle2 size={14} /> Mark Paid
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      addReminder({
                        title: `Renew ${r.mobileAlias} (${r.operator})`,
                        description: `Plan expires ${formatDateDisplay(r.validityEnd, data.profile.dateFormat)}`,
                        dueAt: `${addDaysISO(r.validityEnd, -1)}T09:00`,
                        repeatRule: 'none',
                        linkedRecordType: 'recharge',
                        linkedRecordId: r.id,
                        status: 'active',
                        notifyBrowser: true,
                      })
                    }
                  >
                    <BellPlus size={14} /> Remind
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--red-700)', marginLeft: 'auto' }} onClick={() => deleteRecharge(r.id)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </section>
            );
          })
        )}
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Record Mobile Recharge"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" form="rch-form" className="btn btn-primary">Save Recharge</button>
          </>
        }
      >
        <form id="rch-form" onSubmit={handleAdd} className="stack-md">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="rch-alias">Nickname / Label *</label>
              <input id="rch-alias" className="input" placeholder="e.g., Personal SIM, Mom's Phone" value={alias} onChange={(e) => setAlias(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-num">Mobile Number (optional)</label>
              <input id="rch-num" className="input" placeholder="98450 00000" value={number} onChange={(e) => setNumber(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-op">Operator</label>
              <select id="rch-op" className="select" value={operator} onChange={(e) => setOperator(e.target.value)}>
                {OPERATORS.map((op) => <option key={op} value={op}>{op}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-amt">Plan Amount ({currency}) *</label>
              <input id="rch-amt" className="input tabular-nums" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-date">Recharge Date</label>
              <input id="rch-date" type="date" className="input" value={rechargeDate} onChange={(e) => setRechargeDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-val">Validity (Days)</label>
              <input id="rch-val" type="number" min={1} max={365} className="input" value={validityDays} onChange={(e) => setValidityDays(Number(e.target.value))} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-status">Status</label>
              <select id="rch-status" className="select" value={status} onChange={(e) => setStatus(e.target.value as RechargeStatus)}>
                <option value="paid">Paid / Completed (deducts balance)</option>
                <option value="planned">Planned (no balance impact yet)</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rch-acc">Payment Account</label>
              <select id="rch-acc" className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({formatMoney(balances[a.id] ?? 0, currency)})</option>
                ))}
              </select>
            </div>
            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
                <input type="checkbox" checked={createRem} onChange={(e) => setCreateRem(e.target.checked)} />
                <span>Automatically create an expiry reminder 1 day before plan ends (FR-062)</span>
              </label>
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="rch-notes">Notes</label>
              <input id="rch-notes" className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          {err && <div className="alert alert-danger">{err}</div>}
        </form>
      </Modal>
    </div>
  );
}
