import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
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
import { addDaysISO, formatDateDisplay, getMonthBounds, getTodayISO } from '../utils/date';
import { computePeriodSummary, getDerivedObligationStatus, isExpenseTransaction, isIncomeTransaction } from '../utils/ledger';
import { exportReportPDF, exportTransactionsCSV } from '../utils/export';
import { formatMoney, percentOf, safeAdd } from '../utils/money';

export function ReportsView() {
  const { data } = useApp();
  const today = getTodayISO();
  const month = getMonthBounds(today);

  const [startDate, setStartDate] = useState(month.start);
  const [endDate, setEndDate] = useState(month.end);

  const periodTx = useMemo(() => {
    if (!data) return [];
    return data.transactions
      .filter((t) => t.status === 'posted' && t.transactionDate >= startDate && t.transactionDate <= endDate)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate));
  }, [data, startDate, endDate]);

  const summary = useMemo(() => {
    if (!data) return null;
    return computePeriodSummary(data.transactions, startDate, endDate);
  }, [data, startDate, endDate]);

  const catBreakdown = useMemo(() => {
    if (!data) return [];
    const div = data.profile.currency === 'JPY' ? 1 : 100;
    const catMap = new Map(data.categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();
    let totalExp = 0;
    for (const tx of periodTx) {
      if (!isExpenseTransaction(tx)) continue;
      const cid = tx.categoryId ?? 'cat_other_exp';
      totals.set(cid, safeAdd(totals.get(cid) ?? 0, tx.amountMinor));
      totalExp = safeAdd(totalExp, tx.amountMinor);
    }
    return Array.from(totals.entries())
      .map(([id, minor]) => ({
        id,
        name: catMap.get(id)?.name ?? 'Other',
        color: catMap.get(id)?.color ?? '#64748b',
        minor,
        value: minor / div,
        pct: percentOf(minor, totalExp),
      }))
      .sort((a, b) => b.minor - a.minor);
  }, [data, periodTx]);

  const dailySeries = useMemo(() => {
    if (!data) return [];
    const div = data.profile.currency === 'JPY' ? 1 : 100;
    const byDay = new Map<string, { day: string; Income: number; Expenses: number }>();
    for (const tx of periodTx) {
      if (!byDay.has(tx.transactionDate)) {
        byDay.set(tx.transactionDate, { day: tx.transactionDate.slice(5), Income: 0, Expenses: 0 });
      }
      const entry = byDay.get(tx.transactionDate)!;
      if (isIncomeTransaction(tx)) entry.Income += tx.amountMinor / div;
      if (isExpenseTransaction(tx)) entry.Expenses += tx.amountMinor / div;
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, val]) => val);
  }, [data, periodTx]);

  if (!data || !summary) return null;
  const currency = data.profile.currency;
  const peopleMap = new Map(data.people.map((p) => [p.id, p.name]));

  const activeObs = data.obligations.filter((o) => !o.deleted);
  const totalRecvOrig = activeObs.filter((o) => o.kind === 'receivable').reduce((s, o) => safeAdd(s, o.originalAmountMinor), 0);
  const totalRecvOut = activeObs.filter((o) => o.kind === 'receivable').reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);
  const totalPayOrig = activeObs.filter((o) => o.kind !== 'receivable').reduce((s, o) => safeAdd(s, o.originalAmountMinor), 0);
  const totalPayOut = activeObs.filter((o) => o.kind !== 'receivable').reduce((s, o) => safeAdd(s, o.outstandingAmountMinor), 0);

  const handleExportPDF = () => {
    exportReportPDF({
      title: 'Financial Summary Report',
      subtitle: `Period: ${formatDateDisplay(startDate, data.profile.dateFormat)} to ${formatDateDisplay(endDate, data.profile.dateFormat)} • Profile: ${data.profile.displayName}`,
      summaryPairs: [
        ['Total Income', formatMoney(summary.incomeMinor, currency)],
        ['Total Expenses', formatMoney(summary.expenseMinor, currency)],
        ['Net Cash Flow', formatMoney(summary.netMinor, currency, { showSign: true })],
        ['Business Profit', formatMoney(summary.profitMinor, currency)],
      ],
      transactions: periodTx,
      accounts: data.accounts,
      categories: data.categories,
      currency,
      dateFormat: data.profile.dateFormat,
      fileName: `money-tracker-report-${startDate}-to-${endDate}.pdf`,
    });
  };

  return (
    <div className="stack-lg">
      {/* Range & Export Bar */}
      <section className="card">
        <div className="row-between">
          <div className="row-wrap">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStartDate(today); setEndDate(today); }}>Today</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStartDate(addDaysISO(today, -6)); setEndDate(today); }}>7 Days</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStartDate(month.start); setEndDate(month.end); }}>This Month</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setStartDate(addDaysISO(today, -90)); setEndDate(today); }}>90 Days</button>
            <input type="date" className="input" style={{ width: 'auto', padding: '6px 10px' }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <span className="text-muted">to</span>
            <input type="date" className="input" style={{ width: 'auto', padding: '6px 10px' }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                exportTransactionsCSV(
                  periodTx,
                  data.accounts,
                  data.categories,
                  currency,
                  data.profile.dateFormat,
                  `money-tracker-${startDate}-to-${endDate}.csv`
                )
              }
            >
              <FileSpreadsheet size={15} /> Export CSV
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={handleExportPDF}>
              <FileText size={15} /> Export PDF
            </button>
          </div>
        </div>
      </section>

      {/* Summary KPIs */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Income</span>
          <span className="kpi-value positive">{formatMoney(summary.incomeMinor, currency)}</span>
          <span className="kpi-foot">{periodTx.filter(isIncomeTransaction).length} income entries</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Expenses</span>
          <span className="kpi-value negative">{formatMoney(summary.expenseMinor, currency)}</span>
          <span className="kpi-foot">{periodTx.filter(isExpenseTransaction).length} expense/bill entries</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Net Cash Result</span>
          <span className={`kpi-value ${summary.netMinor >= 0 ? 'positive' : 'negative'}`}>
            {formatMoney(summary.netMinor, currency, { showSign: true })}
          </span>
          <span className="kpi-foot">Income − Expenses</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Profit (Revenue − Cost)</span>
          <span className="kpi-value">{formatMoney(summary.profitMinor, currency)}</span>
          <span className="kpi-foot">Rev {formatMoney(summary.profitRevenueMinor, currency)} − Cost {formatMoney(summary.profitCostMinor, currency)}</span>
        </div>
      </div>

      {/* Charts */}
      <div className="grid-dashboard-main">
        <section className="card">
          <div className="card-header">
            <h3 className="card-title">Daily Income vs Expenses</h3>
            <span className="badge badge-navy">{periodTx.length} records</span>
          </div>
          {dailySeries.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 0' }}><p>No data in selected range.</p></div>
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <BarChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={52} />
                  <Tooltip formatter={(val) => `${currency} ${Number(val ?? 0).toLocaleString()}`} />
                  <Legend />
                  <Bar dataKey="Income" fill="#059669" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expenses" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Category Breakdown</h3>
          {catBreakdown.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 0' }}><p>No expenses in this period.</p></div>
          ) : (
            <>
              <div style={{ width: '100%', height: 180 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={catBreakdown} dataKey="value" nameKey="name" innerRadius={46} outerRadius={74} paddingAngle={2}>
                      {catBreakdown.map((c) => <Cell key={c.id} fill={c.color} />)}
                    </Pie>
                    <Tooltip formatter={(val) => `${currency} ${Number(val ?? 0).toLocaleString()}`} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="stack-sm" style={{ marginTop: 8 }}>
                {catBreakdown.map((c) => (
                  <div key={c.id} className="row-between" style={{ fontSize: '0.84rem' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                      <span style={{ width: 9, height: 9, borderRadius: '50%', background: c.color }} />
                      {c.name} ({c.pct}%)
                    </span>
                    <strong className="tabular-nums">{formatMoney(c.minor, currency)}</strong>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Receivable / Payable / Pending Payments Report (FR-103) */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="row-between" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <h3 className="card-title">Receivable, Payable &amp; Pending-Payment Report (FR-103)</h3>
            <p className="card-subtitle">
              Receivable Outstanding: <strong>{formatMoney(totalRecvOut, currency)}</strong> (of {formatMoney(totalRecvOrig, currency)}) •{' '}
              Payable/Dues Outstanding: <strong>{formatMoney(totalPayOut, currency)}</strong> (of {formatMoney(totalPayOrig, currency)})
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
            <Download size={14} /> Print Report
          </button>
        </div>
        <div className="table-wrap" style={{ border: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Party</th>
                <th>Kind</th>
                <th>Purpose</th>
                <th className="text-right">Original</th>
                <th className="text-right">Settled</th>
                <th className="text-right">Outstanding</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {activeObs.length === 0 ? (
                <tr><td colSpan={7} className="text-muted">No obligations recorded.</td></tr>
              ) : (
                activeObs.map((ob) => {
                  const st = getDerivedObligationStatus(ob, today);
                  return (
                    <tr key={ob.id}>
                      <td><strong>{peopleMap.get(ob.partyId) ?? 'Party'}</strong></td>
                      <td>{ob.kind === 'receivable' ? 'To Receive' : ob.kind === 'payable' ? 'Borrowed' : 'Shop/Bill Due'}</td>
                      <td>{ob.purpose}</td>
                      <td className="text-right tabular-nums">{formatMoney(ob.originalAmountMinor, currency)}</td>
                      <td className="text-right tabular-nums">{formatMoney(ob.originalAmountMinor - ob.outstandingAmountMinor, currency)}</td>
                      <td className="text-right tabular-nums" style={{ fontWeight: 700 }}>{formatMoney(ob.outstandingAmountMinor, currency)}</td>
                      <td>
                        <span className={`badge ${st === 'settled' ? 'badge-green' : st === 'overdue' ? 'badge-red' : st === 'partial' ? 'badge-amber' : 'badge-navy'}`}>
                          {st}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
