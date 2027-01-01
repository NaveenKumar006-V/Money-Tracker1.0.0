import React, { useMemo, useState } from 'react';
import { Plus, Store, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { Obligation, PartyType } from '../types/models';
import { addDaysISO, formatDateDisplay, getTodayISO } from '../utils/date';
import { getDerivedObligationStatus } from '../utils/ledger';
import { formatMoney, minorToInputString, parseToMinor, safeAdd } from '../utils/money';

export function PaymentsView() {
  const { data, balances, addPerson, addObligationWithLedger, recordSettlement, deleteObligation } = useApp();
  const today = getTodayISO();

  const [partyTypeFilter, setPartyTypeFilter] = useState<'all' | PartyType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unsettled' | 'partial' | 'overdue' | 'settled'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [settling, setSettling] = useState<Obligation | null>(null);

  const [partyId, setPartyId] = useState('');
  const [inlinePartyName, setInlinePartyName] = useState('');
  const [inlinePartyType, setInlinePartyType] = useState<PartyType>('shop');
  const [purpose, setPurpose] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(addDaysISO(today, 7));
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState('');

  const [setAmt, setSetAmt] = useState('');
  const [setDate, setSetDate] = useState(today);
  const [setAcc, setSetAcc] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [setErr, setSetErr] = useState('');

  const rows = useMemo(() => {
    if (!data) return [];
    const pMap = new Map(data.people.map((p) => [p.id, p]));
    return data.obligations
      .filter((o) => !o.deleted && o.kind === 'pending_payment')
      .filter((o) => (partyTypeFilter === 'all' ? true : pMap.get(o.partyId)?.partyType === partyTypeFilter))
      .filter((o) => (statusFilter === 'all' ? true : getDerivedObligationStatus(o, today) === statusFilter))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [data, partyTypeFilter, statusFilter, today]);

  if (!data) return null;
  const currency = data.profile.currency;
  const activeAccounts = data.accounts.filter((a) => a.active);
  const pMap = new Map(data.people.map((p) => [p.id, p]));

  const totalPending = data.obligations
    .filter((o) => !o.deleted && o.kind === 'pending_payment')
    .reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);
  const overdueTotal = data.obligations
    .filter((o) => !o.deleted && o.kind === 'pending_payment' && getDerivedObligationStatus(o, today) === 'overdue')
    .reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const minor = parseToMinor(amount, currency);
    if (minor === null || minor <= 0) {
      setFormErr('Enter a valid amount greater than zero.');
      return;
    }
    let useId = partyId;
    if (!useId && inlinePartyName.trim()) {
      useId = addPerson({ name: inlinePartyName.trim(), partyType: inlinePartyType }).id;
    }
    if (!useId) {
      setFormErr('Select a shop/supplier or enter a new party name.');
      return;
    }
    addObligationWithLedger({
      kind: 'pending_payment',
      partyId: useId,
      purpose: purpose.trim() || 'Pending bill / store due',
      amountMinor: minor,
      issueDate: today,
      dueDate,
      accountId: activeAccounts[0]?.id,
      createCashMovement: false,
      notes: notes.trim() || undefined,
    });
    setAddOpen(false);
  };

  const handleSettle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!settling) return;
    setSetErr('');
    const minor = parseToMinor(setAmt, currency);
    if (minor === null || minor <= 0) {
      setSetErr('Enter a valid positive settlement amount.');
      return;
    }
    const res = recordSettlement({
      obligationId: settling.id,
      amountMinor: minor,
      date: setDate,
      accountId: setAcc || activeAccounts[0]?.id,
      notes: settleNotes.trim() || undefined,
    });
    if (!res.ok) {
      setSetErr(res.error);
      return;
    }
    setSettling(null);
  };

  return (
    <div className="stack-lg">
      <div className="grid-2">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total Pending Shop &amp; Supplier Dues</span>
            <span className="kpi-icon amber"><Store size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(totalPending, currency)}</div>
          <div className="kpi-foot">Unsettled and partially settled payment dues</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Overdue Payments</span>
            <span className="kpi-icon red"><Store size={18} /></span>
          </div>
          <div className="kpi-value negative">{formatMoney(overdueTotal, currency)}</div>
          <div className="kpi-foot">Derived automatically when due date &lt; today</div>
        </div>
      </div>

      <section className="card">
        <div className="row-between">
          <div className="row-wrap">
            <select className="select" style={{ width: 'auto' }} value={partyTypeFilter} onChange={(e) => setPartyTypeFilter(e.target.value as 'all' | PartyType)}>
              <option value="all">All Party Types</option>
              <option value="shop">Shop</option>
              <option value="supplier">Supplier</option>
              <option value="service">Service</option>
              <option value="other">Other</option>
            </select>
            <select className="select" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
              <option value="all">All Statuses</option>
              <option value="overdue">Overdue</option>
              <option value="unsettled">Pending / Unsettled</option>
              <option value="partial">Partially Settled</option>
              <option value="settled">Settled</option>
            </select>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setFormErr('');
              setPartyId('');
              setInlinePartyName('');
              setPurpose('');
              setAmount('');
              setDueDate(addDaysISO(today, 7));
              setNotes('');
              setAddOpen(true);
            }}
          >
            <Plus size={15} /> Add Pending Payment
          </button>
        </div>
      </section>

      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {rows.length === 0 ? (
          <div className="empty-state">
            <h4>No matching pending payments</h4>
            <p>Track shop khata balances, supplier invoices, and utility dues with partial or full settlements.</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Party / Shop</th>
                  <th>Type</th>
                  <th>Purpose</th>
                  <th>Due Date</th>
                  <th className="text-right">Outstanding</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((ob) => {
                  const party = pMap.get(ob.partyId);
                  const st = getDerivedObligationStatus(ob, today);
                  return (
                    <tr key={ob.id}>
                      <td><strong>{party?.name ?? 'Party'}</strong></td>
                      <td><span className="badge badge-slate">{party?.partyType ?? 'other'}</span></td>
                      <td>{ob.purpose}</td>
                      <td>{formatDateDisplay(ob.dueDate, data.profile.dateFormat)}</td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                        {formatMoney(ob.outstandingAmountMinor, currency)}
                        {ob.outstandingAmountMinor !== ob.originalAmountMinor && (
                          <div className="form-hint">of {formatMoney(ob.originalAmountMinor, currency)}</div>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${st === 'settled' ? 'badge-green' : st === 'overdue' ? 'badge-red' : st === 'partial' ? 'badge-amber' : 'badge-navy'}`}>
                          {st === 'settled' ? 'Settled' : st === 'overdue' ? 'Overdue' : st === 'partial' ? 'Partially Settled' : 'Pending'}
                        </span>
                      </td>
                      <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                        <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 6 }}>
                          {ob.outstandingAmountMinor > 0 && (
                            <button
                              type="button"
                              className="btn btn-gold btn-sm"
                              onClick={() => {
                                setSetErr('');
                                setSettling(ob);
                                setSetAmt(minorToInputString(ob.outstandingAmountMinor, currency));
                                setSetDate(today);
                                setSetAcc(activeAccounts[0]?.id ?? '');
                                setSettleNotes('');
                              }}
                            >
                              Settle Payment
                            </button>
                          )}
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--red-700)' }} onClick={() => deleteObligation(ob.id)}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Pending Shop / Supplier Payment"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" form="add-due-form" className="btn btn-primary">Save Due Record</button>
          </>
        }
      >
        <form id="add-due-form" onSubmit={handleAdd} className="stack-md">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="due-party">Existing Party</label>
              <select id="due-party" className="select" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                <option value="">— Create new shop/supplier —</option>
                {data.people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.partyType})</option>
                ))}
              </select>
            </div>
            {!partyId && (
              <>
                <div className="form-field">
                  <label className="form-label" htmlFor="due-new-name">Party Name *</label>
                  <input id="due-new-name" className="input" placeholder="e.g., Metro Hardware" value={inlinePartyName} onChange={(e) => setInlinePartyName(e.target.value)} />
                </div>
                <div className="form-field">
                  <label className="form-label" htmlFor="due-new-type">Party Type</label>
                  <select id="due-new-type" className="select" value={inlinePartyType} onChange={(e) => setInlinePartyType(e.target.value as PartyType)}>
                    <option value="shop">Shop</option>
                    <option value="supplier">Supplier</option>
                    <option value="service">Service</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </>
            )}
            <div className="form-field">
              <label className="form-label" htmlFor="due-amt">Total Amount ({currency}) *</label>
              <input id="due-amt" className="input tabular-nums" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="due-date">Due Date *</label>
              <input id="due-date" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="due-purpose">Purpose / Bill Reference *</label>
              <input id="due-purpose" className="input" placeholder="e.g., Monthly grocery credit, plumbing service" value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="due-notes">Notes</label>
              <textarea id="due-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          {formErr && <div className="alert alert-danger">{formErr}</div>}
        </form>
      </Modal>

      <Modal
        open={Boolean(settling)}
        onClose={() => setSettling(null)}
        title="Settle Pending Payment"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSettling(null)}>Cancel</button>
            <button type="submit" form="settle-due-form" className="btn btn-primary">Confirm Settlement</button>
          </>
        }
      >
        {settling && (
          <form id="settle-due-form" onSubmit={handleSettle} className="stack-md">
            <div className="alert alert-info">
              <span>
                Settling <strong>{pMap.get(settling.partyId)?.name}</strong> — {settling.purpose}. Outstanding:{' '}
                <strong>{formatMoney(settling.outstandingAmountMinor, currency)}</strong>.
              </span>
            </div>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="sd-amt">Payment Amount ({currency}) *</label>
                <input id="sd-amt" className="input tabular-nums" inputMode="decimal" value={setAmt} onChange={(e) => setSetAmt(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="sd-date">Date</label>
                <input id="sd-date" type="date" className="input" value={setDate} onChange={(e) => setSetDate(e.target.value)} />
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="sd-acc">Payment Account</label>
                <select id="sd-acc" className="select" value={setAcc} onChange={(e) => setSetAcc(e.target.value)}>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({formatMoney(balances[a.id] ?? 0, currency)})</option>
                  ))}
                </select>
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="sd-notes">Notes</label>
                <input id="sd-notes" className="input" placeholder="Optional receipt/bill reference" value={settleNotes} onChange={(e) => setSettleNotes(e.target.value)} />
              </div>
            </div>
            {setErr && <div className="alert alert-danger">{setErr}</div>}
          </form>
        )}
      </Modal>
    </div>
  );
}
