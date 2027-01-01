import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  Edit3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { Transaction, TransactionType } from '../types/models';
import { formatDateDisplay } from '../utils/date';
import { exportTransactionsCSV } from '../utils/export';
import { TRANSACTION_LABELS } from '../utils/ledger';
import { formatMoney } from '../utils/money';

interface TransactionsViewProps {
  onAdd: () => void;
  onEdit: (tx: Transaction) => void;
}

export function TransactionsView({ onAdd, onEdit }: TransactionsViewProps) {
  const {
    data,
    softDeleteTransaction,
    restoreTransaction,
    permanentDeleteTransaction,
    duplicateTransaction,
    toggleShareTransaction,
  } = useApp();

  const [tab, setTab] = useState<'active' | 'trash'>('active');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [viewing, setViewing] = useState<Transaction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    if (!data) return [];
    const accMap = new Map(data.accounts.map((a) => [a.id, a.name.toLowerCase()]));
    const catMap = new Map(data.categories.map((c) => [c.id, c.name.toLowerCase()]));
    const q = search.trim().toLowerCase();

    return data.transactions
      .filter((tx) => (tab === 'active' ? tx.status === 'posted' : tx.status === 'deleted'))
      .filter((tx) => (typeFilter === 'all' ? true : tx.type === typeFilter))
      .filter((tx) =>
        accountFilter === 'all' ? true : tx.accountId === accountFilter || tx.toAccountId === accountFilter
      )
      .filter((tx) => (categoryFilter === 'all' ? true : tx.categoryId === categoryFilter))
      .filter((tx) => (startDate ? tx.transactionDate >= startDate : true))
      .filter((tx) => (endDate ? tx.transactionDate <= endDate : true))
      .filter((tx) => {
        if (!q) return true;
        const amtStr = String(tx.amountMinor / 100);
        return (
          tx.description.toLowerCase().includes(q) ||
          (tx.notes ?? '').toLowerCase().includes(q) ||
          (accMap.get(tx.accountId) ?? '').includes(q) ||
          (tx.categoryId ? (catMap.get(tx.categoryId) ?? '').includes(q) : false) ||
          amtStr.includes(q) ||
          TRANSACTION_LABELS[tx.type].toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.transactionDate}T${b.transactionTime}`.localeCompare(`${a.transactionDate}T${a.transactionTime}`));
  }, [data, tab, typeFilter, accountFilter, categoryFilter, startDate, endDate, search]);

  if (!data) return null;
  const currency = data.profile.currency;
  const accMap = new Map(data.accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(data.categories.map((c) => [c.id, c.name]));
  const activeGroup = data.familyGroups.find((g) => g.status === 'active');
  const trashCount = data.transactions.filter((t) => t.status === 'deleted').length;

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setAccountFilter('all');
    setCategoryFilter('all');
    setStartDate('');
    setEndDate('');
  };

  const hasFilters = Boolean(search || typeFilter !== 'all' || accountFilter !== 'all' || categoryFilter !== 'all' || startDate || endDate);

  return (
    <div className="stack-lg">
      <div className="row-between">
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'active' ? 'active' : ''}`} onClick={() => setTab('active')}>
            Posted Ledger ({data.transactions.filter((t) => t.status === 'posted').length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'trash' ? 'active' : ''}`} onClick={() => setTab('trash')}>
            Trash / Soft-Deleted ({trashCount})
          </button>
        </div>

        <div className="row-wrap">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => exportTransactionsCSV(filtered, data.accounts, data.categories, currency, data.profile.dateFormat)}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
            <Plus size={15} />
            <span>Add Transaction</span>
          </button>
        </div>
      </div>

      {/* Filters (FR-100 & FR-101) */}
      <section className="card">
        <div className="filter-bar">
          <div className="form-field search-wrap">
            <label className="form-label" htmlFor="tx-search">Search</label>
            <Search size={15} style={{ top: 'calc(50% + 12px)' }} />
            <input
              id="tx-search"
              className="input"
              placeholder="Description, note, account, category or amount..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="tx-f-type">Type</label>
            <select id="tx-f-type" className="select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | TransactionType)}>
              <option value="all">All Types</option>
              {Object.entries(TRANSACTION_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>{lbl}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="tx-f-acc">Account</label>
            <select id="tx-f-acc" className="select" value={accountFilter} onChange={(e) => setAccountFilter(e.target.value)}>
              <option value="all">All Accounts</option>
              {data.accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="tx-f-cat">Category</label>
            <select id="tx-f-cat" className="select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">All Categories</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="tx-f-from">From</label>
            <input id="tx-f-from" type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="form-field">
            <label className="form-label" htmlFor="tx-f-to">To</label>
            <input id="tx-f-to" type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </div>
        {hasFilters && (
          <div className="row-between" style={{ marginTop: 12 }}>
            <span className="form-hint">Showing {filtered.length} matching records</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
              <X size={14} /> Clear Filters
            </button>
          </div>
        )}
      </section>

      {/* Ledger Table */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {filtered.length === 0 ? (
          <div className="empty-state">
            <h4>{tab === 'trash' ? 'Trash is empty' : 'No matching transactions found'}</h4>
            <p>{tab === 'trash' ? 'Soft-deleted entries will appear here so you can restore them anytime.' : 'Try adjusting your filters or record a new transaction.'}</p>
          </div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Type</th>
                  <th>Account</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((tx) => {
                  const isInflow = tx.type === 'income' || tx.type === 'borrowed' || tx.type === 'repayment_in';
                  const isNeutral = tx.type === 'transfer' || tx.type === 'profit' || tx.type === 'adjustment';
                  const canEdit =
                    tab === 'active' &&
                    (tx.type === 'expense' || tx.type === 'income' || tx.type === 'profit' || tx.type === 'transfer');

                  return (
                    <tr key={tx.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: 500 }}>{formatDateDisplay(tx.transactionDate, data.profile.dateFormat)}</div>
                        <div className="form-hint">{tx.transactionTime}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--navy-900)' }}>{tx.description}</div>
                        <div className="item-meta">
                          {tx.categoryId && <span>{catMap.get(tx.categoryId)}</span>}
                          {tx.isFamilyShared ? (
                            <span className="badge badge-gold">Family Shared</span>
                          ) : (
                            <span className="badge badge-slate">Personal</span>
                          )}
                          {tx.receiptDataUrl && <span className="badge badge-navy">Receipt</span>}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            isInflow ? 'badge-green' : tx.type === 'transfer' ? 'badge-navy' : tx.type === 'profit' ? 'badge-gold' : tx.type === 'adjustment' ? 'badge-amber' : 'badge-red'
                          }`}
                        >
                          {TRANSACTION_LABELS[tx.type]}
                        </span>
                      </td>
                      <td>
                        {accMap.get(tx.accountId) ?? 'Account'}
                        {tx.toAccountId && ` → ${accMap.get(tx.toAccountId) ?? 'Account'}`}
                      </td>
                      <td className="text-right tabular-nums">
                        <span className={isInflow ? 'text-positive' : isNeutral ? '' : 'text-negative'} style={{ fontWeight: 700 }}>
                          {tx.type === 'adjustment'
                            ? formatMoney(tx.amountMinor, currency, { showSign: true })
                            : `${isInflow ? '+' : isNeutral ? '' : '−'}${formatMoney(Math.abs(tx.amountMinor), currency)}`}
                        </span>
                      </td>
                      <td className="text-right" style={{ whiteSpace: 'nowrap' }}>
                        <div className="row-wrap" style={{ justifyContent: 'flex-end', gap: 4 }}>
                          <button type="button" className="btn btn-ghost btn-icon btn-sm" title="View details" onClick={() => setViewing(tx)}>
                            <Eye size={15} />
                          </button>
                          {tab === 'active' ? (
                            <>
                              {canEdit && (
                                <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Edit" onClick={() => onEdit(tx)}>
                                  <Edit3 size={15} />
                                </button>
                              )}
                              {canEdit && (
                                <button type="button" className="btn btn-ghost btn-icon btn-sm" title="Duplicate" onClick={() => duplicateTransaction(tx.id)}>
                                  <Copy size={15} />
                                </button>
                              )}
                              <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--red-700)' }} title="Delete" onClick={() => setConfirmDelete(tx)}>
                                <Trash2 size={15} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => restoreTransaction(tx.id)}>
                                <RotateCcw size={13} /> Restore
                              </button>
                              <button type="button" className="btn btn-danger btn-sm" onClick={() => permanentDeleteTransaction(tx.id)}>
                                Delete Forever
                              </button>
                            </>
                          )}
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

      {/* Details Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title="Transaction Details"
        footer={
          <>
            {viewing && activeGroup && viewing.type === 'expense' && viewing.status === 'posted' && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  toggleShareTransaction(viewing.id, activeGroup.id, !viewing.isFamilyShared);
                  setViewing((prev) => (prev ? { ...prev, isFamilyShared: !prev.isFamilyShared } : null));
                }}
              >
                {viewing.isFamilyShared ? 'Stop Sharing with Family' : 'Share with Family'}
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setViewing(null)}>Close</button>
          </>
        }
      >
        {viewing && (
          <div className="stack-md">
            <div className="row-between">
              <span className="badge badge-navy">{TRANSACTION_LABELS[viewing.type]}</span>
              <span className="kpi-value tabular-nums" style={{ fontSize: '1.35rem' }}>
                {formatMoney(viewing.amountMinor, currency, { showSign: viewing.type === 'adjustment' })}
              </span>
            </div>
            <div className="form-grid" style={{ fontSize: '0.88rem' }}>
              <div><strong>Description:</strong> {viewing.description}</div>
              <div><strong>Date:</strong> {formatDateDisplay(viewing.transactionDate, data.profile.dateFormat)} {viewing.transactionTime}</div>
              <div><strong>Account:</strong> {accMap.get(viewing.accountId)}{viewing.toAccountId ? ` → ${accMap.get(viewing.toAccountId)}` : ''}</div>
              <div><strong>Category:</strong> {viewing.categoryId ? catMap.get(viewing.categoryId) : '—'}</div>
              <div><strong>Visibility:</strong> {viewing.isFamilyShared ? 'Family Shared' : 'Private / Personal'}</div>
              <div><strong>Record ID:</strong> <code>{viewing.id}</code></div>
              {viewing.type === 'profit' && (
                <>
                  <div><strong>Revenue:</strong> {formatMoney(viewing.revenueMinor ?? 0, currency)}</div>
                  <div><strong>Cost:</strong> {formatMoney(viewing.costMinor ?? 0, currency)}</div>
                </>
              )}
              {viewing.notes && <div style={{ gridColumn: '1 / -1' }}><strong>Notes:</strong> {viewing.notes}</div>}
            </div>
            {viewing.receiptDataUrl && (
              <div>
                <div className="form-label" style={{ marginBottom: 6 }}>Attached Receipt ({viewing.receiptName})</div>
                <img
                  src={viewing.receiptDataUrl}
                  alt="Attached transaction receipt"
                  style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 12, border: '1px solid var(--border)' }}
                />
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Soft Delete Confirmation (FR-023) */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Confirm Deletion"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirmDelete) softDeleteTransaction(confirmDelete.id);
                setConfirmDelete(null);
              }}
            >
              Move to Trash
            </button>
          </>
        }
      >
        {confirmDelete && (
          <div className="stack-sm">
            <p style={{ margin: 0 }}>
              Move <strong>{confirmDelete.description}</strong> ({formatMoney(confirmDelete.amountMinor, currency)}) to Trash?
            </p>
            <div className="alert alert-info">
              Balances will recalculate immediately. Linked repayment/settlement entries will also restore their outstanding balance.
              You can restore soft-deleted transactions anytime from the Trash tab.
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
