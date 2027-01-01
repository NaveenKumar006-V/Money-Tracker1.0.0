import React, { useMemo, useState } from 'react';
import { Bell, BellRing, CheckCircle2, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp } from '../context/AppContext';
import type { Reminder, ReminderRepeat } from '../types/models';
import { formatDateTimeDisplay, getTodayISO } from '../utils/date';
import { computePeriodSummary, getDerivedReminderState } from '../utils/ledger';
import { formatMoney } from '../utils/money';

type FilterTab = 'today' | 'overdue' | 'upcoming' | 'completed';

export function RemindersView() {
  const { data, addReminder, completeReminder, snoozeReminder, deleteReminder, updateProfile, pushToast } = useApp();
  const today = getTodayISO();

  const [tab, setTab] = useState<FilterTab>('today');
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [dueAt, setDueAt] = useState(`${today}T18:00`);
  const [repeatRule, setRepeatRule] = useState<ReminderRepeat>('none');
  const [notifyBrowser, setNotifyBrowser] = useState(true);

  const grouped = useMemo(() => {
    const out: Record<FilterTab, Reminder[]> = { today: [], overdue: [], upcoming: [], completed: [] };
    if (!data) return out;
    for (const r of data.reminders) {
      const s = getDerivedReminderState(r, today);
      if (s === 'completed') out.completed.push(r);
      else if (s === 'overdue') out.overdue.push(r);
      else if (s === 'today' || s === 'snoozed') out.today.push(r);
      else out.upcoming.push(r);
    }
    return out;
  }, [data, today]);

  if (!data) return null;
  const todaySummary = computePeriodSummary(data.transactions, today, today);
  const list = grouped[tab];

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      pushToast('warning', 'This browser does not support desktop notifications.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      updateProfile({ browserNotifications: true });
      new Notification('Money Tracker Reminders Enabled', {
        body: `Daily summary scheduled for ${data.profile.dailySummaryTime}.`,
      });
    } else {
      updateProfile({ browserNotifications: false });
      pushToast('warning', 'Browser notification permission denied. In-app reminders remain active.');
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addReminder({
      title: title.trim(),
      description: desc.trim() || undefined,
      dueAt,
      repeatRule,
      linkedRecordType: 'custom',
      status: 'active',
      notifyBrowser,
    });
    setTitle('');
    setDesc('');
    setRepeatRule('none');
    setAddOpen(false);
  };

  return (
    <div className="stack-lg">
      {/* Daily Summary Prompt (FR-093) */}
      <section className="card card-royal">
        <div className="row-between">
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--gold-400)', letterSpacing: '0.08em', textTransform: 'uppercase', fontWeight: 600 }}>
              Daily Summary Prompt ({data.profile.dailySummaryTime})
            </div>
            <div style={{ fontSize: '1.08rem', fontWeight: 600, marginTop: 4 }}>
              Today: {formatMoney(todaySummary.incomeMinor, data.profile.currency)} in •{' '}
              {formatMoney(todaySummary.expenseMinor, data.profile.currency)} out •{' '}
              {grouped.today.length + grouped.overdue.length} pending item(s)
            </div>
          </div>
          <div className="row-wrap">
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRequestNotifications}>
              <BellRing size={15} />
              <span>{data.profile.browserNotifications ? 'Browser Alerts On' : 'Enable Browser Alerts'}</span>
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={() => setAddOpen(true)}>
              <Plus size={15} /> New Reminder
            </button>
          </div>
        </div>
      </section>

      <div className="tabs">
        {(
          [
            ['today', `Today (${grouped.today.length})`],
            ['overdue', `Overdue (${grouped.overdue.length})`],
            ['upcoming', `Upcoming (${grouped.upcoming.length})`],
            ['completed', `Completed (${grouped.completed.length})`],
          ] as Array<[FilterTab, string]>
        ).map(([k, lbl]) => (
          <button key={k} type="button" className={`tab-btn ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
            {lbl}
          </button>
        ))}
      </div>

      <section className="card">
        {list.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Bell size={22} /></div>
            <h4>No {tab} reminders</h4>
            <p>Add reminders for bills, repayments, recharges, or daily cash counts.</p>
          </div>
        ) : (
          <div className="stack-sm">
            {list.map((rem) => {
              const state = getDerivedReminderState(rem, today);
              return (
                <div key={rem.id} className="item-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="item-title" style={{ textDecoration: state === 'completed' ? 'line-through' : 'none', opacity: state === 'completed' ? 0.65 : 1 }}>
                      {rem.title}
                    </div>
                    {rem.description && <div className="form-hint">{rem.description}</div>}
                    <div className="item-meta" style={{ marginTop: 4 }}>
                      <span className={`badge ${state === 'overdue' ? 'badge-red' : state === 'completed' ? 'badge-green' : state === 'today' ? 'badge-amber' : 'badge-navy'}`}>
                        {state}
                      </span>
                      <span>{formatDateTimeDisplay(rem.dueAt, data.profile.dateFormat)}</span>
                      {rem.repeatRule !== 'none' && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Repeat size={12} /> {rem.repeatRule}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="row-wrap" style={{ gap: 6 }}>
                    {state !== 'completed' && (
                      <>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => snoozeReminder(rem.id, 60)}>
                          <Clock size={13} /> Snooze 1h
                        </button>
                        <button type="button" className="btn btn-gold btn-sm" onClick={() => completeReminder(rem.id)}>
                          <CheckCircle2 size={14} /> Done
                        </button>
                      </>
                    )}
                    <button type="button" className="btn btn-ghost btn-icon btn-sm" style={{ color: 'var(--red-700)' }} onClick={() => deleteReminder(rem.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Create Reminder"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" form="rem-form" className="btn btn-primary">Save Reminder</button>
          </>
        }
      >
        <form id="rem-form" onSubmit={handleAdd} className="stack-md">
          <div className="form-grid">
            <div className="form-field full">
              <label className="form-label" htmlFor="rem-title">Title *</label>
              <input id="rem-title" className="input" placeholder="e.g., Pay electricity bill, follow up with friend" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rem-due">Date &amp; Time *</label>
              <input id="rem-due" type="datetime-local" className="input" value={dueAt} onChange={(e) => setDueAt(e.target.value)} required />
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor="rem-rep">Repeat</label>
              <select id="rem-rep" className="select" value={repeatRule} onChange={(e) => setRepeatRule(e.target.value as ReminderRepeat)}>
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>
            <div className="form-field full">
              <label className="form-label" htmlFor="rem-desc">Notes</label>
              <textarea id="rem-desc" className="textarea" value={desc} onChange={(e) => setDesc(e.target.value)} />
            </div>
            <div className="form-field full">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem' }}>
                <input type="checkbox" checked={notifyBrowser} onChange={(e) => setNotifyBrowser(e.target.checked)} />
                <span>Allow browser notification (when permission granted)</span>
              </label>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
