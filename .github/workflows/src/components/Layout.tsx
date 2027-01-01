import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Receipt,
  Settings,
  Smartphone,
  Store,
  Users,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavRoute } from '../types/models';
import { getTodayISO } from '../utils/date';
import { getDerivedReminderState } from '../utils/ledger';

interface NavDef {
  id: NavRoute;
  label: string;
  section: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavDef[] = [
  { id: 'dashboard', label: 'Dashboard', section: 'Overview', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transactions', section: 'Overview', icon: ArrowLeftRight },
  { id: 'accounts', label: 'Accounts', section: 'Overview', icon: Wallet },
  { id: 'budget', label: 'Weekly Budget', section: 'Overview', icon: Gauge },
  { id: 'people', label: 'People (Lent/Borrowed)', section: 'Obligations', icon: Users },
  { id: 'payments', label: 'Pending Payments', section: 'Obligations', icon: Store },
  { id: 'recharges', label: 'Mobile Recharges', section: 'Obligations', icon: Smartphone },
  { id: 'reminders', label: 'Reminders', section: 'Planning', icon: Bell },
  { id: 'reports', label: 'Reports & Export', section: 'Planning', icon: BarChart3 },
  { id: 'family', label: 'Family Expenses', section: 'Workspace', icon: UsersRound },
  { id: 'settings', label: 'Settings & Backup', section: 'Workspace', icon: Settings },
];

const PAGE_TITLES: Record<NavRoute, string> = {
  dashboard: 'Dashboard Overview',
  transactions: 'Transactions Ledger',
  accounts: 'Cash & Bank Accounts',
  budget: 'Weekly Spending Limits',
  people: 'Money Given & Received',
  payments: 'Shop & Supplier Payments',
  recharges: 'Mobile Recharge Tracker',
  reminders: 'Daily Reminders',
  reports: 'Financial Reports & Export',
  family: 'Family Expense Sharing',
  settings: 'Settings & Google Drive Backup',
};

interface LayoutProps {
  route: NavRoute;
  onNavigate: (r: NavRoute) => void;
  onQuickAdd: () => void;
  children: React.ReactNode;
}

export function Layout({ route, onNavigate, onQuickAdd, children }: LayoutProps) {
  const { data, signOut } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const dueCount = useMemo(() => {
    if (!data) return 0;
    const today = getTodayISO();
    return data.reminders.filter((r) => {
      const s = getDerivedReminderState(r, today);
      return s === 'today' || s === 'overdue';
    }).length;
  }, [data]);

  const overduePaymentsCount = useMemo(() => {
    if (!data) return 0;
    const today = getTodayISO();
    return data.obligations.filter(
      (o) => !o.deleted && o.kind === 'pending_payment' && o.outstandingAmountMinor > 0 && o.dueDate < today
    ).length;
  }, [data]);

  const sections = ['Overview', 'Obligations', 'Planning', 'Workspace'];
  const initials = (data?.profile.displayName || 'MT')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleNav = (r: NavRoute) => {
    onNavigate(r);
    setSidebarOpen(false);
  };

  return (
    <div className="app-shell">
      <div className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`} onClick={() => setSidebarOpen(false)} />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <div className="brand-mark">M</div>
          <div className="sidebar-brand-text">
            <strong>Money Tracker</strong>
            <span>Personal Ledger</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon mobile-menu-btn"
            style={{ marginLeft: 'auto', color: '#e2e8f0' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {sections.map((section) => (
            <div key={section}>
              <div className="nav-section-label">{section}</div>
              {NAV_ITEMS.filter((i) => i.section === section).map((item) => {
                const Icon = item.icon;
                const badge =
                  item.id === 'reminders' && dueCount > 0
                    ? dueCount
                    : item.id === 'payments' && overduePaymentsCount > 0
                    ? overduePaymentsCount
                    : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-btn ${route === item.id ? 'active' : ''}`}
                    onClick={() => handleNav(item.id)}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                    {badge > 0 && <span className="nav-badge">{badge}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="avatar-circle">{initials}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {data?.profile.displayName}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'rgba(226,232,240,0.65)' }}>
              {data?.profile.authMode === 'google' ? 'Google Account' : 'Local Profile'} • {data?.profile.currency}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            style={{ color: '#cbd5e1' }}
            onClick={signOut}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="btn btn-secondary btn-icon mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{PAGE_TITLES[route]}</h1>
          </div>

          <div className="topbar-actions">
            {data?.profile.isDemoSeeded && (
              <span className="badge badge-gold hide-xs" title="Loaded with FRD Appendix A demo records">
                Demo Data
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm hide-xs"
              onClick={() => handleNav('reminders')}
              aria-label="View reminders"
            >
              <Bell size={15} />
              <span>{dueCount > 0 ? `${dueCount} Due` : 'Reminders'}</span>
            </button>
            <button type="button" className="btn btn-gold btn-sm" onClick={onQuickAdd}>
              <Plus size={16} />
              <span>Add Entry</span>
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        {[
          { id: 'dashboard' as NavRoute, label: 'Home', icon: LayoutDashboard },
          { id: 'transactions' as NavRoute, label: 'Ledger', icon: Receipt },
          { id: 'accounts' as NavRoute, label: 'Accounts', icon: Wallet },
          { id: 'budget' as NavRoute, label: 'Budget', icon: Gauge },
          { id: 'people' as NavRoute, label: 'People', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-btn ${route === item.id ? 'active' : ''}`}
              onClick={() => handleNav(item.id)}
            >
              <Icon size={19} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
