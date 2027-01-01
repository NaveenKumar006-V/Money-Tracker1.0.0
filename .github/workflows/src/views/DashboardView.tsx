import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  Briefcase,
  CheckCircle2,
  Landmark,
  Plus,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import type { NavRoute } from '../types/models';
import { addDaysISO, formatDateDisplay, formatRelativeDay, getMonthBounds, getTodayISO, getWeekBounds } from '../utils/date';
import {
  computePeriodSummary,
  computeWeeklyBudgetSnapshot,
  getDerivedObligationStatus,
  getDerivedReminderState,
  isExpenseTransaction,
  isIncomeTransaction,
  TRANSACTION_LABELS,
} from '../utils/ledger';
import { formatMoney, safeAdd } from '../utils/money';

type PeriodKey = 'daily' | 'weekly' | 'monthly' | 'custom';

interface DashboardViewProps {
  onNavigate: (route: NavRoute) => void;
  onQuickAdd: (type?: 'expense' | 'income' | 'profit' | 'transfer') => void;
}

export function DashboardView({ onNavigate, onQuickAdd }: DashboardViewProps) {
  const { data, balances, completeReminder } = useApp();
  const today = getTodayISO();
  const [period, setPeriod] = useState<PeriodKey>('daily');
  const [customStart, setCustomStart] = useState(addDaysISO(today, -30));
  const [customEnd, setCustomEnd] = useState(today);

  const range = useMemo(() => {
    if (!data) return { start: today, end: today, label: 'Today' };
    if (period === 'daily') return { start: today, end: today, label: "Today's" };
    if (period === 'weekly') {
      const b = getWeekBounds(today, data.profile.weekStartDay);
      return { ...b, label: 'This Week' };
    }
    if (period === 'monthly') {
      const b = getMonthBounds(today);
      return { ...b, label: 'This Month' };
    }
    return { start: customStart, end: customEnd, label: 'Selected Period' };
  }, [period, today, data, customStart, customEnd]);

  const summary = useMemo(() => {
    if (!data) return null;
    return computePeriodSummary(data.transactions, range.start, range.end);
  }, [data, range]);

  const budgetSnap = useMemo(() => {
    if (!data) return null;
    return computeWeeklyBudgetSnapshot(data.transactions, data.budget, data.profile, today);
  }, [data, today]);

  // 7-day cash flow series
  const trendData = useMemo(() => {
    if (!data) return [];
    const currencyDiv = data.profile.currency === 'JPY' ? 1 : 100;
    const pts = [];
    for (let i = 6; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      let inc = 0;
      let exp = 0;
      for (const tx of data.transactions) {
        if (tx.status !== 'posted' || tx.transactionDate !== d) continue;
        if (isIncomeTransaction(tx)) inc = safeAdd(inc, tx.amountMinor);
        if (isExpenseTransaction(tx)) exp = safeAdd(exp, tx.amountMinor);
      }
      pts.push({
        day: d.slice(5),
        Income: inc / currencyDiv,
        Expenses: exp / currencyDiv,
      });
    }
    return pts;
  }, [data, today]);

  // Category pie breakdown for current month
  const categoryData = useMemo(() => {
    if (!data) return [];
    const currencyDiv = data.profile.currency === 'JPY' ? 1 : 100;
    const month = getMonthBounds(today);
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();
    for (const tx of data.transactions) {
      if (!isExpenseTransaction(tx)) continue;
      if (tx.transactionDate < month.start || tx.transactionDate > month.end) continue;
      const key = tx.categoryId ?? 'cat_other_exp';
      totals.set(key, safeAdd(totals.get(key) ?? 0, tx.amountMinor));
    }
    return Array.from(totals.entries())
      .map(([id, minor]) => ({
        name: catMap.get(id)?.name ?? 'Other',
        color: catMap.get(id)?.color ?? '#64748b',
        value: minor / currencyDiv,
        minor,
      }))
      .sort((a, b) => b.minor - a.minor)
      .slice(0, 6);
  }, [data, today]);

  if (!data || !summary || !budgetSnap) return null;
  const currency = data.profile.currency;

  const cashBalance = data.accounts
    .filter((a) => a.active && a.type === 'cash')
    .reduce((acc, a) => safeAdd(acc, balances[a.id] ?? 0), 0);

  const bankBalance = data.accounts
    .filter((a) => a.active && a.type === 'bank')
    .reduce((acc, a) => safeAdd(acc, balances[a.id] ?? 0), 0);

  const activeObs = data.obligations.filter((o) => !o.deleted && o.outstandingAmountMinor > 0);
  const toReceive = activeObs
    .filter((o) => o.kind === 'receivable')
    .reduce((sum, o) => safeAdd(sum, o.outstandingAmountMinor), 0);
  const toPay = activeObs
    .filter((o) => o.kind === 'payable' || o.kind === 'pending_payment')
    .reduce((sum, o) => safeAdd(sum, o.outstandingAmountMinor), 0);
  const overdueAmount = activeObs
    .filter((o) => getDerivedObligationStatus(o, today) === 'overdue')
    .reduce((sum, o) => safeAdd(sum, o.outstandingAmountMinor), 0);

  const upcomingReminders = data.reminders
    .filter((r) => {
      const s = getDerivedReminderState(r, today);
      return s === 'overdue' || s === 'today' || s === 'upcoming';
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .slice(0, 4);

  const dueTodayCount = data.reminders.filter((r) => {
    const s = getDerivedReminderState(r, today);
    return s === 'today' || s === 'overdue';
  }).length;

  const recentTx = data.transactions
    .filter((t) => t.status === 'posted')
    .sort((a, b) => `${b.transactionDate}T${b.transactionTime}`.localeCompare(`${a.transactionDate}T${a.transactionTime}`))
    .slice(0, 6);

  const accMap = new Map(data.accounts.map((a) => [a.id, a.name]));
  const catMap = new Map(data.categories.map((c) => [c.id, c.name]));

  const budgetStateLabel =
    budgetSnap.state === 'exceeded'
      ? 'Limit Exceeded'
      : budgetSnap.state === 'near_limit'
      ? 'Near Limit'
      : 'On Track';

  const budgetBadgeClass =
    budgetSnap.state === 'exceeded'
      ? 'badge-red'
      : budgetSnap.state === 'near_limit'
      ? 'badge-amber'
      : 'badge-green';

  return (
    <div className="stack-lg">
      {/* Greeting & Period Selector */}
      <div className="row-between">
        <div>
          <h2 className="font-display" style={{ margin: 0, fontSize: '1.5rem', color: 'var(--navy-900)' }}>
            Welcome back, {data.profile.displayName.split(' ')[0]}
          </h2>
          <p className="card-subtitle">
            {formatDateDisplay(today, data.profile.dateFormat)} • Total Net Liquidity:{' '}
            <strong style={{ color: 'var(--navy-900)' }}>{formatMoney(safeAdd(cashBalance, bankBalance), currency)}</strong>
          </p>
        </div>

        <div className="row-wrap">
          <div className="tabs" role="tablist" aria-label="Dashboard period">
            {(['daily', 'weekly', 'monthly', 'custom'] as PeriodKey[]).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                className={`tab-btn ${period === p ? 'active' : ''}`}
                onClick={() => setPeriod(p)}
              >
                {p[0].toUpperCase() + p.slice(1)}
              </button>
            ))}
          </div>
          {period === 'custom' && (
            <div className="row-wrap" style={{ gap: 6 }}>
              <input type="date" className="input" style={{ width: 'auto', padding: '6px 10px' }} value={customStart} onChange={(e) => setCustomStart(e.target.value)} />
              <span className="text-muted">to</span>
              <input type="date" className="input" style={{ width: 'auto', padding: '6px 10px' }} value={customEnd} onChange={(e) => setCustomEnd(e.target.value)} />
            </div>
          )}
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="quick-actions">
        <button type="button" className="quick-tile" onClick={() => onQuickAdd('expense')}>
          <span className="kpi-icon red"><TrendingDown size={18} /></span>
          <span>Add Expense</span>
        </button>
        <button type="button" className="quick-tile" onClick={() => onQuickAdd('income')}>
          <span className="kpi-icon green"><TrendingUp size={18} /></span>
          <span>Add Income</span>
        </button>
        <button type="button" className="quick-tile" onClick={() => onQuickAdd('transfer')}>
          <span className="kpi-icon navy"><ArrowLeftRight size={18} /></span>
          <span>Transfer Funds</span>
        </button>
        <button type="button" className="quick-tile" onClick={() => onNavigate('people')}>
          <span className="kpi-icon gold"><Users size={18} /></span>
          <span>Lend / Borrow</span>
        </button>
      </div>

      {/* Appendix A KPI Grid (8 core metrics) */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{range.label} Income</span>
            <span className="kpi-icon green"><ArrowDownLeft size={18} /></span>
          </div>
          <div className="kpi-value positive">{formatMoney(summary.incomeMinor, currency)}</div>
          <div className="kpi-foot">Cash received (excl. profit entries)</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{range.label} Expenses</span>
            <span className="kpi-icon red"><ArrowUpRight size={18} /></span>
          </div>
          <div className="kpi-value negative">{formatMoney(summary.expenseMinor, currency)}</div>
          <div className="kpi-foot">Expenses, recharges &amp; bill settlements</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span className="kpi-label">{range.label} Net Result</span>
            <span className={`kpi-icon ${summary.netMinor >= 0 ? 'green' : 'red'}`}>
              <TrendingUp size={18} />
            </span>
          </div>
          <div className={`kpi-value ${summary.netMinor >= 0 ? 'positive' : 'negative'}`}>
            {formatMoney(summary.netMinor, currency, { showSign: true })}
          </div>
          <div className="kpi-foot">Income − Expenses</div>
        </div>

        <div className="kpi-card" style={{ borderColor: 'rgba(201,162,75,0.45)', background: 'linear-gradient(180deg,#fffef9 0%,#ffffff 100%)' }}>
          <div className="kpi-top">
            <span className="kpi-label">Business Profit (Separate)</span>
            <span className="kpi-icon gold"><Briefcase size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(summary.profitMinor, currency)}</div>
          <div className="kpi-foot">Rev − Cost (not double-counted as cash)</div>
        </div>

        <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('accounts')}>
          <div className="kpi-top">
            <span className="kpi-label">Cash-in-Hand</span>
            <span className="kpi-icon gold"><Wallet size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(cashBalance, currency)}</div>
          <div className="kpi-foot">Physical cash balance</div>
        </div>

        <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('accounts')}>
          <div className="kpi-top">
            <span className="kpi-label">Total Bank Balance</span>
            <span className="kpi-icon navy"><Landmark size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(bankBalance, currency)}</div>
          <div className="kpi-foot">{data.accounts.filter((a) => a.active && a.type === 'bank').length} active bank accounts</div>
        </div>

        <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('people')}>
          <div className="kpi-top">
            <span className="kpi-label">To Receive (Lent)</span>
            <span className="kpi-icon green"><Users size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(toReceive, currency)}</div>
          <div className="kpi-foot">Unsettled &amp; partial receivables</div>
        </div>

        <div className="kpi-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('payments')}>
          <div className="kpi-top">
            <span className="kpi-label">To Pay (Borrowed + Dues)</span>
            <span className={`kpi-icon ${overdueAmount > 0 ? 'red' : 'amber'}`}><AlertCircle size={18} /></span>
          </div>
          <div className="kpi-value">{formatMoney(toPay, currency)}</div>
          <div className="kpi-foot">
            {overdueAmount > 0 ? (
              <span className="text-negative">Overdue: {formatMoney(overdueAmount, currency)}</span>
            ) : (
              `${dueTodayCount} reminder${dueTodayCount === 1 ? '' : 's'} due today`
            )}
          </div>
        </div>
      </div>

      {/* Weekly Budget Control Card (FRD Section 16) */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Weekly Spending Limit ({formatDateDisplay(budgetSnap.start, data.profile.dateFormat)} – {formatDateDisplay(budgetSnap.end, data.profile.dateFormat)})</h3>
            <p className="card-subtitle">
              Automatic calculation across cash &amp; bank expenses • Mode: <strong>{data.profile.budgetEnforcement === 'block' ? 'Blocking' : 'Warning-only'}</strong>
            </p>
          </div>
          <div className="row-wrap">
            <span className={`badge ${budgetBadgeClass}`}>{budgetStateLabel} ({budgetSnap.pct}%)</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('budget')}>
              Manage Budget
            </button>
          </div>
        </div>

        <div className="progress-track" role="progressbar" aria-valuenow={Math.min(100, budgetSnap.pct)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`progress-fill ${budgetSnap.state}`} style={{ width: `${Math.min(100, budgetSnap.pct)}%` }} />
        </div>

        <div className="row-between" style={{ marginTop: 12, fontSize: '0.88rem' }}>
          <span>
            Spent: <strong className="tabular-nums">{formatMoney(budgetSnap.spentMinor, currency)}</strong> of{' '}
            <strong className="tabular-nums">{formatMoney(budgetSnap.limitMinor, currency)}</strong>
          </span>
          <span className={budgetSnap.remainingMinor < 0 ? 'text-negative' : 'text-positive'}>
            {budgetSnap.remainingMinor < 0
              ? `Overspent by ${formatMoney(Math.abs(budgetSnap.remainingMinor), currency)}`
              : `${formatMoney(budgetSnap.remainingMinor, currency)} remaining`}
          </span>
        </div>
      </section>

      {/* Charts Row */}
      <div className="grid-dashboard-main">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">7-Day Income vs Expenses</h3>
              <p className="card-subtitle">Transfers and adjustments are excluded</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('reports')}>
              Full Reports
            </button>
          </div>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} width={52} />
                <Tooltip formatter={(val) => `${data.profile.currency} ${Number(val ?? 0).toLocaleString()}`} />
                <Legend />
                <Bar dataKey="Income" fill="#059669" radius={[5, 5, 0, 0]} />
                <Bar dataKey="Expenses" fill="#0F2043" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Spending by Category</h3>
              <p className="card-subtitle">Current month breakdown</p>
            </div>
          </div>
          {categoryData.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 10px' }}>
              <p>No categorized expenses recorded this month yet.</p>
            </div>
          ) : (
            <>
              <div style={{ width: '100%', height: 185 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3}>
                      {categoryData.map((c) => (
                        <Cell key={c.name} fill={c.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val) => `${data.profile.currency} ${Number(val ?? 0).toLocaleString()}`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="stack-sm" style={{ marginTop: 6 }}>
                {categoryData.slice(0, 4).map((c) => (
                  <div key={c.name} className="row-between" style={{ fontSize: '0.82rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: c.color }} />
                      {c.name}
                    </span>
                    <strong className="tabular-nums">{formatMoney(c.minor, currency)}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Recent Transactions & Reminders */}
      <div className="grid-dashboard-main">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Transactions</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('transactions')}>
              View All
            </button>
          </div>
          {recentTx.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><Plus size={22} /></div>
              <h4>No transactions yet</h4>
              <p>Add your first expense or income to start tracking live balances.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onQuickAdd('expense')}>
                Add Transaction
              </button>
            </div>
          ) : (
            <div className="stack-sm">
              {recentTx.map((tx) => {
                const isInflow = tx.type === 'income' || tx.type === 'borrowed' || tx.type === 'repayment_in';
                const isNeutral = tx.type === 'transfer' || tx.type === 'profit' || tx.type === 'adjustment';
                return (
                  <div key={tx.id} className="item-row">
                    <div className="item-row-left">
                      <span className={`item-icon ${isInflow ? 'kpi-icon green' : isNeutral ? 'kpi-icon navy' : 'kpi-icon red'}`}>
                        {isInflow ? <ArrowDownLeft size={16} /> : isNeutral ? <ArrowLeftRight size={16} /> : <ArrowUpRight size={16} />}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="item-title">{tx.description}</div>
                        <div className="item-meta">
                          <span>{formatRelativeDay(tx.transactionDate, today)}</span>
                          <span>•</span>
                          <span>{accMap.get(tx.accountId) ?? 'Account'}</span>
                          {tx.categoryId && <span>• {catMap.get(tx.categoryId)}</span>}
                          {tx.isFamilyShared && <span className="badge badge-gold">Shared</span>}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div
                        className={`tabular-nums ${isInflow ? 'text-positive' : isNeutral ? '' : 'text-negative'}`}
                        style={{ fontWeight: 700, fontSize: '0.92rem' }}
                      >
                        {isInflow ? '+' : isNeutral ? '' : '−'}
                        {formatMoney(Math.abs(tx.amountMinor), currency)}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{TRANSACTION_LABELS[tx.type]}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Upcoming Reminders</h3>
            <span className="badge badge-navy">{dueTodayCount} Due Today</span>
          </div>
          {upcomingReminders.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 10px' }}>
              <div className="empty-state-icon"><Bell size={20} /></div>
              <p>All caught up! No active reminders.</p>
            </div>
          ) : (
            <div className="stack-sm">
              {upcomingReminders.map((rem) => {
                const state = getDerivedReminderState(rem, today);
                return (
                  <div key={rem.id} className="item-row">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="item-title" style={{ whiteSpace: 'normal' }}>{rem.title}</div>
                      <div className="item-meta" style={{ marginTop: 3 }}>
                        <span className={`badge ${state === 'overdue' ? 'badge-red' : state === 'today' ? 'badge-amber' : 'badge-slate'}`}>
                          {state === 'overdue' ? 'Overdue' : state === 'today' ? 'Due Today' : formatRelativeDay(rem.dueAt, today)}
                        </span>
                        <span>{rem.dueAt.split('T')[1]?.slice(0, 5)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon btn-sm"
                      title="Mark complete"
                      aria-label="Mark reminder complete"
                      onClick={() => completeReminder(rem.id)}
                    >
                      <CheckCircle2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-block"
            style={{ marginTop: 12 }}
            onClick={() => onNavigate('reminders')}
          >
            Manage All Reminders
          </button>
        </section>
      </div>
    </div>
  );
}
