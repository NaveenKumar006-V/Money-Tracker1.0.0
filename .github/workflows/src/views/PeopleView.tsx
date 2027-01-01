import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, History, Plus, Trash2, UserPlus } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { Obligation, PartyType } from '../types/models';
import { addDaysISO, formatDateDisplay, getTodayISO } from '../utils/date';
import { getDerivedObligationStatus } from '../utils/ledger';
import { formatMoney, minorToInputString, parseToMinor, safeAdd } from '../utils/money';

export function PeopleView() {
  const { data, balances, addPerson, addObligationWithLedger, recordSettlement, deleteObligation } = useApp();
  const today = getTodayISO();

  const [tab, setTab] = useState<'receivable' | 'payable'>('receivable');
  const [addOpen, setAddOpen] = useState(false);
  const [personOpen, setPersonOpen] = useState(false);
  const [settling, setSettling] = useState<Obligation | null>(null);
  const [historyOb, setHistoryOb] = useState<Obligation | null>(null);

  // Add person form
  const [pName, setPName] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pType, setPType] = useState<PartyType>('friend');
  const [pNotes, setPNotes] = useState('');

  // Add loan form
  const [partyId, setPartyId] = useState('');
  const [newPersonInline, setNewPersonInline] = useState('');
  const [purpose, setPurpose] = useState('');
  const [amount, setAmount] = useState('');
  const [issueDate, setIssueDate] = useState(today);
  const [dueDate, setDueDate] = useState(addDaysISO(today, 14));
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [createMovement, setCreateMovement] = useState(true);
  const [formErr, setFormErr] = useState('');

  // Settlement form
  const [setAmt, setSetAmt] = useState('');
  const [setDate, setSetDate] = useState(today);
  const [setAcc, setSetAcc] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [setErr, setSetErr] = useState('');

  const records = useMemo(() => {
    if (!data) return [];
    return data.obligations
      .filter((o) => !o.deleted && o.kind === tab)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [data, tab]);

  if (!data) return null;
  const currency = data.profile.currency;
  const activeAccounts = data.accounts.filter((a) => a.active);
  const peopleMap = new Map(data.people.map((p) => [p.id, p]));
  const accMap = new Map(data.accounts.map((a) => [a.id, a.name]));

  const totalReceivable = data.obligations
    .filter((o) => !o.deleted && o.kind === 'receivable')
    .reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);
  const totalPayable = data.obligations
    .filter((o) => !o.deleted && o.kind === 'payable')
    .reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);

  const openAddModal = () => {
    setFormErr('');
    setPartyId(data.people[0]?.id ?? '');
    setNewPersonInline('');
    setPurpose('');
    setAmount('');
    setIssueDate(today);
    setDueDate(addDaysISO(today, 14));
    setAccountId(activeAccounts[0]?.id ?? '');
    setNotes('');
    setCreateMovement(true);
    setAddOpen(true);
  };

  const handleAddPerson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pName.trim()) return;
    addPerson({ name: pName.trim(), phone: pPhone.trim() || undefined, partyType: pType, notes: pNotes.trim() || undefined });
    setPName('');
    setPPhone('');
    setPNotes('');
    setPersonOpen(false);
  };

  const handleAddLoan = (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    const minor = parseToMinor(amount, currency);
    if (minor === null || minor <= 0) {
      setFormErr('Enter a valid amount greater than zero.');
      return;
    }
    let usePartyId = partyId;
    if (!usePartyId && newPersonInline.trim()) {
      const created = addPerson({ name: newPersonInline.trim(), partyType: 'friend' });
      usePartyId = created.id;
    }
    if (!usePartyId) {
      setFormErr('Select an existing person or enter a new person name.');
      return;
    }
    addObligationWithLedger({
      kind: tab,
      partyId: usePartyId,
      purpose: purpose.trim() || (tab === 'receivable' ? 'Personal loan given' : 'Personal loan borrowed'),
      amountMinor: minor,
      issueDate,
      dueDate,
      accountId: accountId || activeAccounts[0]?.id,
      createCashMovement: createMovement,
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
      setSetErr('Enter a valid positive repayment amount.');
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

  const statusBadge = (status: ReturnType<typeof getDerivedObligationStatus>) => {
    switch (status) {
      case 'settled':
        return <span className="badge badge-green">Settled</span>;
      case 'overdue':
        return <span className="badge badge-red">Overdue</span>;
      case 'partial':
        return <span className="badge badge-amber">Partially Settled</span>;
      default:
        return <span className="badge badge-navy">Unsettled</span>;
    }
  };

  return (
    <div className="stack-lg">
      <div className="grid-2">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total To Receive (Money Given / Lent)</span>
            <span className="kpi-icon green"><ArrowDownLeft size={18} /></span>
          </div>
          <div className="kpi-value positive">{formatMoney(totalReceivable, currency)}</div>
          <div className="kpi-foot">Outstanding across all people you lent to</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">Total To Pay (Money Received / Borrowed)</span>
            <span className="kpi-icon red"><ArrowUpRight size={18} /></span>
          </div>
          <div className="kpi-value negative">{formatMoney(totalPayable, currency)}</div>
          <div className="kpi-foot">Outstanding personal loans owed to others</div>
        </div>
      </div>

      <div className="row-between">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'receivable' ? 'active' : ''}`} onClick={() => setTab('receivable')}>
            Money Given (Receivable)
          </button>
          <button type="button" className={`tab-btn ${tab === 'payable' ? 'active' : ''}`} onClick={() => setTab('payable')}>
            Money Received (Payable)
          </button>
        </div>
        <div className="row-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPersonOpen(true)}>
            <UserPlus size={15} /> Add Person
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>
            <Plus size={15} /> {tab === 'receivable' ? 'Record Money Given' : 'Record Money Borrowed'}
          </button>
        </div>
      </div>

      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {records.length === 0 ? (
          <div className="empty-state">
            <h4>No {tab === 'receivable' ? 'receivables' : 'payables'} recorded</h4>
            <p>Track money lent or borrowed with partial repayments and automatic balance updates.</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={openAddModal}>Add First Entry</button>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Person &amp; Purpose</th>
                  <th>Due Date</th>
                  <th className="text-right">Original</th>
                  <th className="text-right">Outstanding</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((ob) => {
                  const person = peopleMap.get(ob.partyId);
                  const st = getDerivedObligationStatus(ob, today);
                  return (
                    <tr key={ob.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{person?.name ?? 'Unknown'}</div>
                        <div className="form-hint">{ob.purpose}</div>
                      </td>
                      <td>{formatDateDisplay(ob.dueDate, data.profile.dateFormat)}</td>
                      <td className="text-right tabular-nums">{formatMoney(ob.originalAmountMinor, currency)}</td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>
                        {formatMoney(ob.outstandingAmountMinor, currency)}
                      </td>
                      <td>{statusBadge(st)}</td>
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
                              {tab === 'receivable' ? 'Record Receipt' : 'Repay'}
                            </button>
                          )}
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Repayment history" onClick={() => setHistoryOb(ob)}>
                            <History size={15} />
                          </button>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--red-700)' }} title="Remove" onClick={() => deleteObligation(ob.id)}>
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

      {/* Add Person Modal */}
      <Modal
        open={personOpen}
        onClose={() => setPersonOpen(false)}
        title="Add Person / Contact"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPersonOpen(false)}>Cancel</button>
            <button type="submit" form="add-person-form" className="btn btn-primary">Save Contact</button>
          </>
        }
      >
        <form id="add-person-form" onSubmit={handleAddPerson} className="stack-md">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="per-name">Name *</label>
              <input id="per-name" className="input" value={pName} onChange={(e) => setPName(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="per-phone">Phone (optional)</label>
              <input id="per-phone" className="input" value={pPhone} onChange={(e) => setPPhone(e.target.value)} />
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="per-type">Type</label>
              <select id="per-type" className="select" value={pType} onChange={(e) => setPType(e.target.value as PartyType)}>
                <option value="friend">Friend / Colleague</option>
                <option value="family">Family Member</option>
                <option value="shop">Shop</option>
                <option value="supplier">Supplier</option>
                <option value="service">Service Provider</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="per-notes">Notes</label>
              <textarea id="per-notes" className="textarea" value={pNotes} onChange={(e) => setPNotes(e.target.value)} />
            </div>
          </div>
        </form>
      </Modal>

      {/* Add Loan Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={tab === 'receivable' ? 'Record Money Given (Receivable)' : 'Record Money Received (Payable)'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" form="add-loan-form" className="btn btn-primary">Save Record</button>
          </>
        }
      >
        <form id="add-loan-form" onSubmit={handleAddLoan} className="stack-md">
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label" htmlFor="ln-person">Existing Person</label>
              <select id="ln-person" className="select" value={partyId} onChange={(e) => setPartyId(e.target.value)}>
                <option value="">— Create new below —</option>
                {data.people.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.partyType})</option>
                ))}
              </select>
            </div>
            {!partyId && (
              <div className="form-field">
                <label className="form-label" htmlFor="ln-new-person">New Person Name *</label>
                <input id="ln-new-person" className="input" placeholder="Enter name" value={newPersonInline} onChange={(e) => setNewPersonInline(e.target.value)} />
              </div>
            )}
            <div className="form-field">
              <label className="form-label" htmlFor="ln-amt">Amount ({currency}) *</label>
              <input id="ln-amt" className="input tabular-nums" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="ln-acc">{tab === 'receivable' ? 'Source Account' : 'Receiving Account'}</label>
              <select id="ln-acc" className="select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({formatMoney(balances[a.id] ?? 0, currency)})</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="ln-issue">Date</label>
              <input id="ln-issue" type="date" className="input" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="ln-due">Due Date</label>
              <input id="ln-due" type="date" className="input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="ln-purpose">Purpose</label>
              <input id="ln-purpose" className="input" placeholder="e.g., Medical help, travel split, short-term loan" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
            </div>
            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
                <input type="checkbox" checked={createMovement} onChange={(e) => setCreateMovement(e.target.checked)} />
                <span>
                  Automatically {tab === 'receivable' ? 'deduct from' : 'add to'} selected account balance (FR-040 / FR-050)
                </span>
              </label>
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="ln-notes">Notes</label>
              <textarea id="ln-notes" className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          {formErr && <div className="alert alert-danger">{formErr}</div>}
        </form>
      </Modal>

      {/* Settlement / Repayment Modal */}
      <Modal
        open={Boolean(settling)}
        onClose={() => setSettling(null)}
        title={settling?.kind === 'receivable' ? 'Record Repayment Received' : 'Record Repayment Paid'}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSettling(null)}>Cancel</button>
            <button type="submit" form="set-form" className="btn btn-primary">Save Repayment</button>
          </>
        }
      >
        {settling && (
          <form id="set-form" onSubmit={handleSettle} className="stack-md">
            <div className="alert alert-info">
              <span>
                <strong>{peopleMap.get(settling.partyId)?.name}</strong> • Outstanding:{' '}
                <strong>{formatMoney(settling.outstandingAmountMinor, currency)}</strong>. Repayments update account balances
                without being double-counted as new income or expense.
              </span>
            </div>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="set-amt">Repayment Amount ({currency}) *</label>
                <input id="set-amt" className="input tabular-nums" inputMode="decimal" value={setAmt} onChange={(e) => setSetAmt(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="set-date">Date</label>
                <input id="set-date" type="date" className="input" value={setDate} onChange={(e) => setSetDate(e.target.value)} />
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="set-acc">
                  {settling.kind === 'receivable' ? 'Receiving Account' : 'Payment Account'}
                </label>
                <select id="set-acc" className="select" value={setAcc} onChange={(e) => setSetAcc(e.target.value)}>
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name} ({formatMoney(balances[a.id] ?? 0, currency)})</option>
                  ))}
                </select>
              </div>
              <div className="form-field full">
                <label className="form-label" htmlFor="set-notes">Notes</label>
                <input id="set-notes" className="input" placeholder="e.g., Partial UPI repayment" value={settleNotes} onChange={(e) => setSettleNotes(e.target.value)} />
              </div>
            </div>
            {setErr && <div className="alert alert-danger">{setErr}</div>}
          </form>
        )}
      </Modal>

      {/* Repayment History Modal */}
      <Modal
        open={Boolean(historyOb)}
        onClose={() => setHistoryOb(null)}
        title={historyOb ? `History — ${peopleMap.get(historyOb.partyId)?.name}` : 'Repayment History'}
        footer={<button type="button" className="btn btn-primary" onClick={() => setHistoryOb(null)}>Close</button>}
      >
        {historyOb && (
          <div className="stack-md">
            <div className="form-grid" style={{ fontSize: '0.88rem' }}>
              <div><strong>Purpose:</strong> {historyOb.purpose}</div>
              <div><strong>Original:</strong> {formatMoney(historyOb.originalAmountMinor, currency)}</div>
              <div><strong>Outstanding:</strong> {formatMoney(historyOb.outstandingAmountMinor, currency)}</div>
              <div><strong>Due:</strong> {formatDateDisplay(historyOb.dueDate, data.profile.dateFormat)}</div>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Account</th>
                    <th>Notes</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.settlements.filter((s) => s.obligationId === historyOb.id).length === 0 ? (
                    <tr><td colSpan={4} className="text-muted">No repayments recorded yet.</td></tr>
                  ) : (
                    data.settlements
                      .filter((s) => s.obligationId === historyOb.id)
                      .map((s) => (
                        <tr key={s.id}>
                          <td>{formatDateDisplay(s.date, data.profile.dateFormat)}</td>
                          <td>{accMap.get(s.accountId) ?? 'Account'}</td>
                          <td>{s.notes ?? '—'}</td>
                          <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(s.amountMinor, currency)}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
