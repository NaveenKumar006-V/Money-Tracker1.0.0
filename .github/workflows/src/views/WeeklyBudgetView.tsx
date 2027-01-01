import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Gauge, Save, ShieldAlert } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { formatDateDisplay, getTodayISO } from '../utils/date';
import { computeWeeklyBudgetHistory, computeWeeklyBudgetSnapshot } from '../utils/ledger';
import { formatMoney, minorToInputString, parseToMinor, percentOf } from '../utils/money';

export function WeeklyBudgetView() {
  const { data, updateBudget, updateProfile } = useApp();
  const today = getTodayISO();

  const [overallInput, setOverallInput] = useState(
    data ? minorToInputString(data.budget.overallLimitMinor, data.profile.currency) : '2000'
  );
  const [warnPct, setWarnPct] = useState(data?.profile.budgetAlertWarnPct ?? 80);
  const [limitPct, setLimitPct] = useState(data?.profile.budgetAlertLimitPct ?? 100);
  const [catInputs, setCatInputs] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    if (data) {
      for (const [k, v] of Object.entries(data.budget.categoryLimits)) {
        out[k] = minorToInputString(v, data.profile.currency);
      }
    }
    return out;
  });

  useEffect(() => {
    if (!data) return;
    setOverallInput(minorToInputString(data.budget.overallLimitMinor, data.profile.currency));
    setWarnPct(data.profile.budgetAlertWarnPct);
    setLimitPct(data.profile.budgetAlertLimitPct);
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(data.budget.categoryLimits)) {
      out[k] = minorToInputString(v, data.profile.currency);
    }
    setCatInputs(out);
  }, [data?.budget, data?.profile.currency, data?.profile.budgetAlertWarnPct, data?.profile.budgetAlertLimitPct]);

  const currentSnap = useMemo(() => {
    if (!data) return null;
    return computeWeeklyBudgetSnapshot(data.transactions, data.budget, data.profile, today);
  }, [data, today]);

  const history = useMemo(() => {
    if (!data) return [];
    return computeWeeklyBudgetHistory(data.transactions, data.budget, data.profile, 6, today);
  }, [data, today]);

  if (!data || !currentSnap) return null;
  const currency = data.profile.currency;
  const div = currency === 'JPY' ? 1 : 100;

  const expenseCategories = data.categories.filter((c) => c.kind === 'expense');

  const chartData = history.map((h) => ({
    week: h.start.slice(5),
    Limit: h.limitMinor / div,
    Spent: h.spentMinor / div,
  }));

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const overallMinor = parseToMinor(overallInput, currency);
    if (overallMinor === null || overallMinor <= 0) return;

    const categoryLimits: Record<string, number> = {};
    for (const [catId, raw] of Object.entries(catInputs)) {
      if (!raw.trim()) continue;
      const val = parseToMinor(raw, currency);
      if (val !== null && val > 0) categoryLimits[catId] = val;
    }

    updateBudget(
      {
        overallLimitMinor: overallMinor,
        categoryLimits,
      },
      overallMinor !== data.budget.overallLimitMinor
    );
    updateProfile({
      budgetAlertWarnPct: Math.min(99, Math.max(10, Number(warnPct) || 80)),
      budgetAlertLimitPct: Math.max(50, Number(limitPct) || 100),
    });
  };

  const stateMeta = {
    on_track: { label: 'On Track', cls: 'badge-green', icon: CheckCircle2 },
    near_limit: { label: 'Near Limit', cls: 'badge-amber', icon: AlertTriangle },
    exceeded: { label: 'Limit Exceeded', cls: 'badge-red', icon: ShieldAlert },
  }[currentSnap.state];
  const StateIcon = stateMeta.icon;

  return (
    <div className="stack-lg">
      {/* Current Week Hero Summary */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title" style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Gauge size={20} style={{ color: 'var(--gold-600)' }} />
              Current Budget Week ({formatDateDisplay(currentSnap.start, data.profile.dateFormat)} –{' '}
              {formatDateDisplay(currentSnap.end, data.profile.dateFormat)})
            </h2>
            <p className="card-subtitle">
              Week starts on <strong>{data.profile.weekStartDay === 'monday' ? 'Monday' : 'Sunday'}</strong> • Transfers &amp;
              repayments excluded by default
            </p>
          </div>
          <span className={`badge ${stateMeta.cls}`}>
            <StateIcon size={13} />
            {stateMeta.label} ({currentSnap.pct}%)
          </span>
        </div>

        <div className="grid-3" style={{ marginBottom: 16 }}>
          <div className="kpi-card">
            <span className="kpi-label">Weekly Spending Limit</span>
            <span className="kpi-value">{formatMoney(currentSnap.limitMinor, currency)}</span>
            <span className="kpi-foot">Effective {formatDateDisplay(data.budget.effectiveDate, data.profile.dateFormat)}</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">Spent So Far</span>
            <span className={`kpi-value ${currentSnap.state === 'exceeded' ? 'negative' : ''}`}>
              {formatMoney(currentSnap.spentMinor, currency)}
            </span>
            <span className="kpi-foot">{currentSnap.pct}% of weekly limit used</span>
          </div>
          <div className="kpi-card">
            <span className="kpi-label">{currentSnap.remainingMinor < 0 ? 'Overspent By' : 'Remaining Budget'}</span>
            <span className={`kpi-value ${currentSnap.remainingMinor < 0 ? 'negative' : 'positive'}`}>
              {formatMoney(Math.abs(currentSnap.remainingMinor), currency)}
            </span>
            <span className="kpi-foot">Resets automatically next {data.profile.weekStartDay}</span>
          </div>
        </div>

        <div className="progress-track" style={{ height: 14 }}>
          <div className={`progress-fill ${currentSnap.state}`} style={{ width: `${Math.min(100, currentSnap.pct)}%` }} />
        </div>
      </section>

      <div className="grid-2">
        {/* Configure Limits Form (FR-130, FR-131, FR-134, FR-136, FR-138) */}
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Budget Rules &amp; Category Limits</h3>
              <p className="card-subtitle">Changes save with an effective date for audit history</p>
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="stack-md">
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="b-overall">Overall Weekly Limit ({currency})</label>
                <input
                  id="b-overall"
                  className="input tabular-nums"
                  inputMode="decimal"
                  value={overallInput}
                  onChange={(e) => setOverallInput(e.target.value)}
                  required
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="b-weekstart">Week Start Day (FR-136)</label>
                <select
                  id="b-weekstart"
                  className="select"
                  value={data.profile.weekStartDay}
                  onChange={(e) => updateProfile({ weekStartDay: e.target.value as 'monday' | 'sunday' })}
                >
                  <option value="monday">Monday</option>
                  <option value="sunday">Sunday</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="b-warn">Near-Limit Alert (%)</label>
                <input
                  id="b-warn"
                  type="number"
                  min={10}
                  max={99}
                  className="input"
                  value={warnPct}
                  onChange={(e) => setWarnPct(Number(e.target.value))}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="b-limit">Exceeded Alert (%)</label>
                <input
                  id="b-limit"
                  type="number"
                  min={50}
                  max={200}
                  className="input"
                  value={limitPct}
                  onChange={(e) => setLimitPct(Number(e.target.value))}
                />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="b-enforce">Enforcement Mode (FR-138)</label>
                <select
                  id="b-enforce"
                  className="select"
                  value={data.profile.budgetEnforcement}
                  onChange={(e) => updateProfile({ budgetEnforcement: e.target.value as 'warn' | 'block' })}
                >
                  <option value="warn">Warning-only (allow after alert)</option>
                  <option value="block">Blocking mode</option>
                </select>
              </div>
              <div className="form-field" style={{ justifyContent: 'flex-end' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', paddingBottom: 10 }}>
                  <input
                    type="checkbox"
                    checked={data.profile.budgetAllowOverride}
                    onChange={(e) => updateProfile({ budgetAllowOverride: e.target.checked })}
                  />
                  <span>Allow explicit override in blocking mode</span>
                </label>
              </div>
            </div>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
              <div className="form-label" style={{ marginBottom: 10 }}>Optional Category-Wise Weekly Limits (FR-131)</div>
              <div className="form-grid">
                {expenseCategories.map((cat) => (
                  <div key={cat.id} className="form-field">
                    <label className="form-label" htmlFor={`cat-lim-${cat.id}`} style={{ fontWeight: 500 }}>
                      <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: cat.color, marginRight: 6 }} />
                      {cat.name}
                    </label>
                    <input
                      id={`cat-lim-${cat.id}`}
                      className="input tabular-nums"
                      inputMode="decimal"
                      placeholder="No limit"
                      value={catInputs[cat.id] ?? ''}
                      onChange={(e) => setCatInputs((prev) => ({ ...prev, [cat.id]: e.target.value }))}
                    />
                  </div>
                ))}
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
              <input
                type="checkbox"
                checked={data.budget.includeLendingInBudget}
                onChange={(e) => updateBudget({ includeLendingInBudget: e.target.checked })}
              />
              <span>Include money lent to others inside weekly spending calculation</span>
            </label>

            <button type="submit" className="btn btn-primary">
              <Save size={16} /> Save Budget Configuration
            </button>
          </form>
        </section>

        {/* Category Progress + 6-week History Chart */}
        <div className="stack-lg">
          <section className="card">
            <h3 className="card-title" style={{ marginBottom: 14 }}>Category Spending This Week</h3>
            <div className="stack-sm">
              {expenseCategories
                .filter((c) => (data.budget.categoryLimits[c.id] ?? 0) > 0 || (currentSnap.byCategory[c.id] ?? 0) > 0)
                .map((cat) => {
                  const spent = currentSnap.byCategory[cat.id] ?? 0;
                  const limit = data.budget.categoryLimits[cat.id] ?? 0;
                  const pct = limit > 0 ? percentOf(spent, limit) : 0;
                  const state = limit > 0 ? (pct >= 100 ? 'exceeded' : pct >= warnPct ? 'near_limit' : 'on_track') : 'on_track';
                  return (
                    <div key={cat.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                      <div className="row-between" style={{ fontSize: '0.86rem', marginBottom: 5 }}>
                        <strong>{cat.name}</strong>
                        <span className="tabular-nums">
                          {formatMoney(spent, currency)}
                          {limit > 0 ? ` / ${formatMoney(limit, currency)}` : ' (no limit)'}
                        </span>
                      </div>
                      {limit > 0 && (
                        <div className="progress-track" style={{ height: 8 }}>
                          <div className={`progress-fill ${state}`} style={{ width: `${Math.min(100, pct)}%` }} />
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>

          <section className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>6-Week Budget History (FR-137)</h3>
            <div style={{ width: '100%', height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
                  <Tooltip formatter={(val) => `${currency} ${Number(val ?? 0).toLocaleString()}`} />
                  <Legend />
                  <Bar dataKey="Limit" fill="#C9A24B" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Spent" fill="#0F2043" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Previous Week History Table */}
      <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <h3 className="card-title">Weekly History Log</h3>
        </div>
        <div className="table-wrap" style={{ border: 'none' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Week Period</th>
                <th className="text-right">Limit</th>
                <th className="text-right">Spent</th>
                <th className="text-right">Difference</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {[...history].reverse().map((h) => (
                <tr key={h.start}>
                  <td>{formatDateDisplay(h.start, data.profile.dateFormat)} – {formatDateDisplay(h.end, data.profile.dateFormat)}</td>
                  <td className="text-right tabular-nums">{formatMoney(h.limitMinor, currency)}</td>
                  <td className="text-right tabular-nums">{formatMoney(h.spentMinor, currency)}</td>
                  <td className={`text-right tabular-nums ${h.remainingMinor < 0 ? 'text-negative' : 'text-positive'}`}>
                    {formatMoney(h.remainingMinor, currency, { showSign: true })}
                  </td>
                  <td>
                    <span className={`badge ${h.state === 'exceeded' ? 'badge-red' : h.state === 'near_limit' ? 'badge-amber' : 'badge-green'}`}>
                      {h.state === 'exceeded' ? 'Exceeded' : h.state === 'near_limit' ? 'Near Limit' : 'On Track'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
