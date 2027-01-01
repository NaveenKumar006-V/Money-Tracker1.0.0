import { useCallback, useRef, useState } from 'react';
import { Layout } from './components/Layout';
import { SplashScreen } from './components/SplashScreen';
import { ToastContainer } from './components/Toast';
import { TransactionModal } from './components/TransactionModal';
import { useApp } from './context/AppContext';
import type { NavRoute, Transaction } from './types/models';
import { AccountsView } from './views/AccountsView';
import { AuthView } from './views/AuthView';
import { DashboardView } from './views/DashboardView';
import { FamilyView } from './views/FamilyView';
import { PaymentsView } from './views/PaymentsView';
import { PeopleView } from './views/PeopleView';
import { RechargesView } from './views/RechargesView';
import { RemindersView } from './views/RemindersView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';
import { TransactionsView } from './views/TransactionsView';
import { WeeklyBudgetView } from './views/WeeklyBudgetView';

function AppContent() {
  const { session, data } = useApp();
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<'expense' | 'income' | 'profit' | 'transfer'>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Opening splash (plays once per page load) & Login welcome transition
  const [showOpeningSplash, setShowOpeningSplash] = useState(true);
  const [loginSplashName, setLoginSplashName] = useState<string | null>(null);
  const commitLoginRef = useRef<(() => void) | null>(null);

  const handleOpeningDone = useCallback(() => {
    setShowOpeningSplash(false);
  }, []);

  const handleLoginTransition = useCallback((displayName: string, commit: () => void) => {
    setLoginSplashName(displayName);
    commitLoginRef.current = commit;
    // Commit state cleanly behind the overlay so Dashboard is already mounted on reveal.
    window.setTimeout(() => {
      if (commitLoginRef.current) {
        commitLoginRef.current();
        commitLoginRef.current = null;
      }
      setRoute('dashboard');
    }, 260);
  }, []);

  const handleLoginDone = useCallback(() => {
    if (commitLoginRef.current) {
      commitLoginRef.current();
      commitLoginRef.current = null;
    }
    setLoginSplashName(null);
  }, []);

  const openQuickAdd = (type: 'expense' | 'income' | 'profit' | 'transfer' = 'expense') => {
    setEditingTx(null);
    setTxDefaultType(type);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxModalOpen(true);
  };

  return (
    <>
      {!session || !data ? (
        <AuthView onLoginTransition={handleLoginTransition} />
      ) : (
        <>
          <Layout route={route} onNavigate={setRoute} onQuickAdd={() => openQuickAdd('expense')}>
            <div key={route} className="route-enter">
              {route === 'dashboard' && <DashboardView onNavigate={setRoute} onQuickAdd={openQuickAdd} />}
              {route === 'transactions' && <TransactionsView onAdd={() => openQuickAdd('expense')} onEdit={openEditTx} />}
              {route === 'accounts' && <AccountsView onOpenTransfer={() => openQuickAdd('transfer')} />}
              {route === 'budget' && <WeeklyBudgetView />}
              {route === 'people' && <PeopleView />}
              {route === 'payments' && <PaymentsView />}
              {route === 'recharges' && <RechargesView />}
              {route === 'reminders' && <RemindersView />}
              {route === 'reports' && <ReportsView />}
              {route === 'family' && <FamilyView />}
              {route === 'settings' && <SettingsView />}
            </div>
          </Layout>

          <TransactionModal
            open={txModalOpen}
            onClose={() => {
              setTxModalOpen(false);
              setEditingTx(null);
            }}
            defaultType={txDefaultType}
            editing={editingTx}
          />
        </>
      )}

      <ToastContainer />

      {showOpeningSplash && (
        <SplashScreen mode="opening" onFinish={handleOpeningDone} />
      )}

      {!showOpeningSplash && loginSplashName !== null && (
        <SplashScreen mode="welcome" displayName={loginSplashName} onFinish={handleLoginDone} />
      )}
    </>
  );
}

export default AppContent;
