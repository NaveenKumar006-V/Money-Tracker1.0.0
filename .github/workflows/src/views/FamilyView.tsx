import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Lock,
  Plus,
  ShieldCheck,
  UserMinus,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { FamilyGroup, FamilyMembership } from '../types/models';
import { formatDateDisplay, formatDateTimeDisplay, getTodayISO } from '../utils/date';
import { formatMoney, parseToMinor, safeAdd } from '../utils/money';

export function FamilyView() {
  const {
    data,
    createFamilyGroup,
    updateFamilyGroup,
    inviteFamilyMember,
    updateFamilyMember,
    toggleShareTransaction,
    addSharedFamilyExpense,
    setActiveFamilyViewer,
  } = useApp();
  const today = getTodayISO();

  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [sharingMode, setSharingMode] = useState<FamilyGroup['sharingMode']>('selected_categories');
  const [selectedCats, setSelectedCats] = useState<string[]>(['cat_groceries', 'cat_bills']);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPerm, setInvPerm] = useState<FamilyMembership['permission']>('add_expense');

  const [sharedExpOpen, setSharedExpOpen] = useState(false);
  const [seDesc, setSeDesc] = useState('');
  const [seAmt, setSeAmt] = useState('');
  const [seCat, setSeCat] = useState('cat_groceries');
  const [seDate, setSeDate] = useState(today);
  const [seAcc, setSeAcc] = useState('');
  const [seNotes, setSeNotes] = useState('');

  const activeGroup = data?.familyGroups.find((g) => g.status === 'active') ?? null;

  const sharedExpenses = useMemo(() => {
    if (!data || !activeGroup) return [];
    return data.transactions
      .filter((t) => t.status === 'posted' && t.isFamilyShared && t.familyGroupId === activeGroup.id)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [data, activeGroup]);

  if (!data) return null;
  const currency = data.profile.currency;
  const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
  const expenseCategories = data.categories.filter((c) => c.kind === 'expense');

  const members = activeGroup ? data.familyMembers.filter((m) => m.groupId === activeGroup.id) : [];
  const viewerId = data.activeFamilyViewerId || data.profile.userId;
  const viewerMember = members.find((m) => m.userId === viewerId) ?? members.find((m) => m.role === 'owner');
  const isOwnerViewer = viewerMember?.role === 'owner';
  const canAddShared = viewerMember && viewerMember.invitationStatus === 'accepted' && viewerMember.permission !== 'view_only';
  const isRevoked = viewerMember?.invitationStatus === 'revoked';

  const totalShared = sharedExpenses.reduce((s, tx) => safeAdd(s, tx.amountMinor), 0);
  const byMember = new Map<string, number>();
  for (const tx of sharedExpenses) {
    const key = tx.sharedByName || data.profile.displayName;
    byMember.set(key, safeAdd(byMember.get(key) ?? 0, tx.amountMinor));
  }

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    createFamilyGroup(groupName.trim(), sharingMode, selectedCats);
    setGroupOpen(false);
    setGroupName('');
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !invName.trim() || !invEmail.trim()) return;
    inviteFamilyMember(activeGroup.id, invName.trim(), invEmail.trim(), invPerm);
    setInvName('');
    setInvEmail('');
    setInviteOpen(false);
  };

  const handleAddShared = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const minor = parseToMinor(seAmt, currency);
    if (minor === null || minor <= 0) return;
    addSharedFamilyExpense({
      groupId: activeGroup.id,
      description: seDesc.trim() || 'Shared Household Expense',
      amountMinor: minor,
      categoryId: seCat,
      date: seDate,
      accountId: seAcc || data.accounts[0]?.id,
      notes: seNotes.trim() || undefined,
    });
    setSeDesc('');
    setSeAmt('');
    setSeNotes('');
    setSharedExpOpen(false);
  };

  return (
    <div className="stack-lg">
      {/* Scope Notice per FRD Section 17.5 */}
      <div className="alert alert-info">
        <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>
          <strong>Interactive Family Sharing Preview (FRD Section 17):</strong> Opt-in household sharing with strict
          privacy rules — bank balances, income, loans, and private notes are <em>never</em> exposed to members. Use the
          simulated viewer switcher below to experience <strong>Owner</strong>, <strong>Add Shared Expense</strong>, and{' '}
          <strong>View Only</strong> permissions live. Real multi-device sync requires a backend server (e.g. Firebase/Supabase).
        </span>
      </div>

      {!activeGroup ? (
        <section className="card empty-state">
          <div className="empty-state-icon"><UsersRound size={24} /></div>
          <h4>No family group created yet</h4>
          <p>Create an opt-in household space to share selected expense categories with family members.</p>
          <button type="button" className="btn btn-primary" onClick={() => setGroupOpen(true)}>
            <Plus size={16} /> Create Family Group
          </button>
        </section>
      ) : (
        <>
          {/* Group Header & Viewer Simulator */}
          <section className="card card-royal">
            <div className="row-between">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--gold-400)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
                  Shared Household Space
                </div>
                <h2 className="font-display" style={{ margin: '4px 0', fontSize: '1.65rem' }}>{activeGroup.name}</h2>
                <div style={{ fontSize: '0.84rem', color: 'rgba(226,232,240,0.82)' }}>
                  Total Shared Spending: <strong>{formatMoney(totalShared, currency)}</strong> • Scope:{' '}
                  <strong>
                    {activeGroup.sharingMode === 'all_expenses'
                      ? 'All Expenses'
                      : activeGroup.sharingMode === 'selected_categories'
                      ? `Selected Categories (${activeGroup.sharedCategoryIds.map((id) => catMap.get(id)).filter(Boolean).join(', ') || 'None'})`
                      : 'Manual Selection Only'}
                  </strong>
                </div>
              </div>
              <div className="row-wrap">
                <div>
                  <label htmlFor="fam-viewer" style={{ display: 'block', fontSize: '0.7rem', color: 'var(--gold-400)', marginBottom: 4 }}>
                    Preview As Member
                  </label>
                  <select
                    id="fam-viewer"
                    className="select"
                    style={{ width: 'auto', padding: '6px 10px', fontSize: '0.82rem' }}
                    value={viewerId}
                    onChange={(e) => setActiveFamilyViewer(e.target.value)}
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.userId}>
                        {m.displayName} ({m.role === 'owner' ? 'Owner' : m.invitationStatus === 'revoked' ? 'Revoked' : m.permission})
                      </option>
                    ))}
                  </select>
                </div>
                {canAddShared && (
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    style={{ alignSelf: 'flex-end' }}
                    onClick={() => {
                      setSeAcc(data.accounts[0]?.id ?? '');
                      setSharedExpOpen(true);
                    }}
                  >
                    <Plus size={15} /> Add Shared Expense
                  </button>
                )}
              </div>
            </div>
          </section>

          {isRevoked ? (
            <section className="card alert alert-danger" style={{ padding: 28 }}>
              <Lock size={22} />
              <div>
                <strong>Access Revoked (FR-146):</strong> {viewerMember?.displayName} no longer has access to{' '}
                <strong>{activeGroup.name}</strong>. The owner’s personal ledger and audit history remain completely intact.
              </div>
            </section>
          ) : (
            <div className="grid-dashboard-main">
              {/* Shared Expenses List */}
              <div className="stack-lg">
                <section className="card">
                  <div className="card-header">
                    <div>
                      <h3 className="card-title">Family Shared Expenses ({sharedExpenses.length})</h3>
                      <p className="card-subtitle">Only explicitly shared expenses appear here. Private income &amp; bank balances stay hidden.</p>
                    </div>
                    <span className="badge badge-gold">
                      {isOwnerViewer ? 'Owner Access' : viewerMember?.permission === 'add_expense' ? 'Add Expense' : 'View Only'}
                    </span>
                  </div>

                  {sharedExpenses.length === 0 ? (
                    <div className="empty-state" style={{ padding: '20px 0' }}><p>No shared expenses yet.</p></div>
                  ) : (
                    <div className="stack-sm">
                      {sharedExpenses.map((tx) => (
                        <div key={tx.id} className="item-row">
                          <div>
                            <div className="item-title">{tx.description}</div>
                            <div className="item-meta">
                              <span>{formatDateDisplay(tx.transactionDate, data.profile.dateFormat)}</span>
                              <span>•</span>
                              <span>{catMap.get(tx.categoryId ?? '') ?? 'Expense'}</span>
                              <span>•</span>
                              <span>Added by <strong>{tx.sharedByName || data.profile.displayName}</strong></span>
                            </div>
                          </div>
                          <div className="row-wrap" style={{ gap: 8 }}>
                            <strong className="tabular-nums">{formatMoney(tx.amountMinor, currency)}</strong>
                            {isOwnerViewer && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                title="Stop sharing (remains in private ledger)"
                                onClick={() => toggleShareTransaction(tx.id, activeGroup.id, false)}
                              >
                                <Eye size={14} /> Stop Sharing
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Member Spending Summary */}
                <section className="card">
                  <h3 className="card-title" style={{ marginBottom: 12 }}>Summary by Member (FR-149)</h3>
                  <div className="stack-sm">
                    {Array.from(byMember.entries()).map(([name, minor]) => (
                      <div key={name} className="row-between" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <strong>{name}</strong>
                        <span className="tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(minor, currency)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Members & Sharing Scope (Owner controls) */}
              <div className="stack-lg">
                <section className="card">
                  <div className="card-header">
                    <h3 className="card-title">Members ({members.length})</h3>
                    {isOwnerViewer && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setInviteOpen(true)}>
                        <UserPlus size={14} /> Invite
                      </button>
                    )}
                  </div>
                  <div className="stack-sm">
                    {members.map((m) => (
                      <div key={m.id} className="item-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
                        <div className="row-between">
                          <div>
                            <div className="item-title">{m.displayName}</div>
                            <div className="form-hint">{m.email}</div>
                          </div>
                          <span
                            className={`badge ${
                              m.invitationStatus === 'revoked'
                                ? 'badge-red'
                                : m.invitationStatus === 'pending'
                                ? 'badge-amber'
                                : m.role === 'owner'
                                ? 'badge-gold'
                                : 'badge-green'
                            }`}
                          >
                            {m.role === 'owner' ? 'Owner' : m.invitationStatus}
                          </span>
                        </div>

                        {isOwnerViewer && m.role !== 'owner' && (
                          <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                            <select
                              className="select"
                              style={{ width: 'auto', padding: '4px 8px', fontSize: '0.78rem' }}
                              value={m.permission}
                              disabled={m.invitationStatus === 'revoked'}
                              onChange={(e) =>
                                updateFamilyMember(m.id, { permission: e.target.value as FamilyMembership['permission'] })
                              }
                            >
                              <option value="view_only">View Only</option>
                              <option value="add_expense">Add Shared Expense</option>
                            </select>

                            <div className="row-wrap" style={{ gap: 6 }}>
                              {m.invitationStatus === 'pending' && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => updateFamilyMember(m.id, { invitationStatus: 'accepted' })}
                                >
                                  <CheckCircle2 size={13} /> Simulate Accept
                                </button>
                              )}
                              {m.invitationStatus !== 'revoked' && (
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  style={{ color: 'var(--red-700)' }}
                                  onClick={() => updateFamilyMember(m.id, { invitationStatus: 'revoked' })}
                                >
                                  <UserMinus size={13} /> Revoke
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                {isOwnerViewer && (
                  <section className="card">
                    <h3 className="card-title" style={{ marginBottom: 10 }}>Sharing Scope (FR-142)</h3>
                    <div className="stack-sm">
                      <select
                        className="select"
                        value={activeGroup.sharingMode}
                        onChange={(e) => updateFamilyGroup(activeGroup.id, { sharingMode: e.target.value as FamilyGroup['sharingMode'] })}
                      >
                        <option value="selected_categories">Selected Expense Categories</option>
                        <option value="all_expenses">All Household Expenses</option>
                        <option value="manual">Manual Selection Only</option>
                      </select>
                      {activeGroup.sharingMode === 'selected_categories' && (
                        <div className="row-wrap" style={{ gap: 8, marginTop: 4 }}>
                          {expenseCategories.map((c) => {
                            const checked = activeGroup.sharedCategoryIds.includes(c.id);
                            return (
                              <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? activeGroup.sharedCategoryIds.filter((id) => id !== c.id)
                                      : [...activeGroup.sharedCategoryIds, c.id];
                                    updateFamilyGroup(activeGroup.id, { sharedCategoryIds: next });
                                  }}
                                />
                                <span>{c.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </section>
                )}

                <section className="card">
                  <h3 className="card-title" style={{ marginBottom: 10 }}>Sharing Audit Log (FR-148)</h3>
                  <div className="stack-sm" style={{ maxHeight: 240, overflowY: 'auto' }}>
                    {data.sharingAuditLogs.map((log) => (
                      <div key={log.id} style={{ fontSize: '0.8rem', borderBottom: '1px solid var(--border)', paddingBottom: 8 }}>
                        <strong>{log.actorName}</strong> — {log.action}
                        <div className="form-hint">{log.target}</div>
                        <div className="form-hint">{formatDateTimeDisplay(log.timestamp, data.profile.dateFormat)}</div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create Group Modal */}
      <Modal
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        title="Create Family Group"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setGroupOpen(false)}>Cancel</button>
            <button type="submit" form="grp-form" className="btn btn-primary">Create Group</button>
          </>
        }
      >
        <form id="grp-form" onSubmit={handleCreateGroup} className="stack-md">
          <div className="form-field">
            <label className="form-label" htmlFor="grp-name">Household / Group Name *</label>
            <input id="grp-name" className="input" placeholder="e.g., Home Household" value={groupName} onChange={(e) => setGroupName(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="grp-mode">Default Sharing Scope</label>
            <select id="grp-mode" className="select" value={sharingMode} onChange={(e) => setSharingMode(e.target.value as FamilyGroup['sharingMode'])}>
              <option value="selected_categories">Selected Categories</option>
              <option value="all_expenses">All Expenses</option>
              <option value="manual">Manual Per-Expense Sharing</option>
            </select>
          </div>
          {sharingMode === 'selected_categories' && (
            <div className="row-wrap" style={{ gap: 10 }}>
              {expenseCategories.map((c) => (
                <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.84rem' }}>
                  <input
                    type="checkbox"
                    checked={selectedCats.includes(c.id)}
                    onChange={() =>
                      setSelectedCats((prev) => (prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]))
                    }
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          )}
        </form>
      </Modal>

      {/* Invite Member Modal */}
      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Family Member"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInviteOpen(false)}>Cancel</button>
            <button type="submit" form="inv-form" className="btn btn-primary">Send Invitation</button>
          </>
        }
      >
        <form id="inv-form" onSubmit={handleInvite} className="stack-md">
          <div className="form-field">
            <label className="form-label" htmlFor="inv-name">Member Name *</label>
            <input id="inv-name" className="input" value={invName} onChange={(e) => setInvName(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="inv-email">Email Address *</label>
            <input id="inv-email" type="email" className="input" value={invEmail} onChange={(e) => setInvEmail(e.target.value)} required />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="inv-perm">Permission Level (FR-143)</label>
            <select id="inv-perm" className="select" value={invPerm} onChange={(e) => setInvPerm(e.target.value as FamilyMembership['permission'])}>
              <option value="view_only">View Only</option>
              <option value="add_expense">Add Shared Expense</option>
            </select>
          </div>
        </form>
      </Modal>

      {/* Add Shared Expense Modal */}
      <Modal
        open={sharedExpOpen}
        onClose={() => setSharedExpOpen(false)}
        title="Add Shared Family Expense"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setSharedExpOpen(false)}>Cancel</button>
            <button type="submit" form="se-form" className="btn btn-primary">Add Shared Expense</button>
          </>
        }
      >
        <form id="se-form" onSubmit={handleAddShared} className="stack-md">
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label" htmlFor="se-desc">Description *</label>
              <input id="se-desc" className="input" placeholder="e.g., Supermarket groceries" value={seDesc} onChange={(e) => setSeDesc(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="se-amt">Amount ({currency}) *</label>
              <input id="se-amt" className="input tabular-nums" inputMode="decimal" value={seAmt} onChange={(e) => setSeAmt(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="se-date">Date</label>
              <input id="se-date" type="date" className="input" value={seDate} onChange={(e) => setSeDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="se-cat">Category</label>
              <select id="se-cat" className="select" value={seCat} onChange={(e) => setSeCat(e.target.value)}>
                {expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="se-acc">Payment Account</label>
              <select id="se-acc" className="select" value={seAcc} onChange={(e) => setSeAcc(e.target.value)}>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="se-notes">Notes</label>
              <input id="se-notes" className="input" value={seNotes} onChange={(e) => setSeNotes(e.target.value)} />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
