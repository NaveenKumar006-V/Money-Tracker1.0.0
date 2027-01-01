import React, { useState } from 'react';
import {
  ArrowRight,
  CloudCog,
  Gauge,
  Lock,
  ShieldCheck,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { makeId } from '../utils/date';
import { IS_GOOGLE_CONFIGURED, requestGoogleSignInProfile } from '../utils/googleAuth';

interface AuthViewProps {
  onLoginTransition?: (displayName: string, commit: () => void) => void;
}

export function AuthView({ onLoginTransition }: AuthViewProps) {
  const { signInLocal, signInGoogle, savedProfiles, pushToast } = useApp();
  const [showNewLocal, setShowNewLocal] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [seedDemo, setSeedDemo] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const triggerLogin = (displayName: string, commit: () => void) => {
    if (onLoginTransition) {
      onLoginTransition(displayName, commit);
    } else {
      commit();
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setGoogleBusy(true);
    try {
      const info = await requestGoogleSignInProfile();
      triggerLogin(info.displayName, () => signInGoogle(info));
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
      pushToast('error', 'Google sign-in could not be completed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleCreateLocal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setAuthError('Please enter your display name.');
      return;
    }
    const cleanName = name.trim();
    const cleanEmail = email.trim() || `${cleanName.toLowerCase().replace(/\s+/g, '.')}@local`;
    triggerLogin(cleanName, () =>
      signInLocal({
        userId: makeId('usr_local'),
        displayName: cleanName,
        email: cleanEmail,
        seedDemo,
      })
    );
  };

  return (
    <div className="auth-shell">
      <section className="auth-hero">
        <div className="auth-brand auth-anim auth-delay-1">
          <div className="brand-mark">M</div>
          <div>
            <strong style={{ fontSize: '1.15rem', letterSpacing: '0.02em' }}>MONEY TRACKER</strong>
            <div style={{ fontSize: '0.72rem', color: '#e4c16b', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              Personal Finance &amp; Payment Ledger
            </div>
          </div>
        </div>

        <div style={{ margin: '48px 0' }} className="auth-anim auth-delay-2">
          <h1>Clarity for every rupee, account, and promise.</h1>
          <p className="lead">
            A royal, trustworthy personal finance web application tracking Cash-in-Hand, Bank Balances, daily expenses,
            income vs profit, money lent &amp; borrowed, shop dues, mobile recharges, weekly budgets, and Google Drive backups.
          </p>

          <div className="auth-features">
            <div className="auth-feature-item">
              <Wallet size={18} />
              <span>Decimal-safe automatic balances with reconciliation</span>
            </div>
            <div className="auth-feature-item">
              <Gauge size={18} />
              <span>Weekly spending limits &amp; category alerts</span>
            </div>
            <div className="auth-feature-item">
              <ShieldCheck size={18} />
              <span>Isolated per-user data &amp; validated JSON / Drive backup</span>
            </div>
            <div className="auth-feature-item">
              <UsersRound size={18} />
              <span>Opt-in Family Sharing with role permissions</span>
            </div>
          </div>
        </div>

        <div style={{ fontSize: '0.78rem', color: 'rgba(226,232,240,0.68)', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Lock size={14} />
          <span>Implements Money Tracker FRD v1.3 • Local-first &amp; GitHub Pages ready</span>
        </div>
      </section>

      <section className="auth-panel-wrap">
        <div className="auth-card auth-card-anim">
          <h2>Sign in to your ledger</h2>
          <p className="card-subtitle" style={{ marginBottom: 22 }}>
            {IS_GOOGLE_CONFIGURED
              ? 'Use Google OAuth for cloud-identified login or explore immediately with a local profile.'
              : 'Runs immediately offline in Demo/Local Mode. Add VITE_GOOGLE_CLIENT_ID in .env to enable live Google OAuth.'}
          </p>

          {authError && (
            <div className="alert alert-danger" style={{ marginBottom: 14 }}>
              {authError}
            </div>
          )}

          {/* Primary instant demo entry */}
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ padding: '12px 16px' }}
            onClick={() => triggerLogin('Arjun Mehta', () => signInLocal())}
          >
            <span>Continue with Demo Profile (INR ₹)</span>
            <ArrowRight size={16} />
          </button>

          <div className="auth-divider">or</div>

          {/* Real Google OAuth (dual-mode) */}
          <button
            type="button"
            className="btn btn-secondary btn-block"
            style={{ padding: '11px 16px' }}
            onClick={handleGoogleSignIn}
            disabled={googleBusy}
          >
            <CloudCog size={17} />
            <span>
              {googleBusy
                ? 'Connecting to Google...'
                : IS_GOOGLE_CONFIGURED
                ? 'Sign in with Google'
                : 'Sign in with Google (Setup Required)'}
            </span>
          </button>

          {!IS_GOOGLE_CONFIGURED && (
            <div className="form-hint" style={{ marginTop: 8, lineHeight: 1.45 }}>
              Google OAuth is ready to activate: copy <code>.env.example</code> to <code>.env</code> and set{' '}
              <code>VITE_GOOGLE_CLIENT_ID</code>. See <code>README.md</code> for setup steps.
            </div>
          )}

          {savedProfiles.filter((p) => p.userId !== 'usr_owner_local').length > 0 && (
            <div style={{ marginTop: 20 }}>
              <div className="form-label" style={{ marginBottom: 8 }}>Recent Isolated Profiles</div>
              <div className="stack-sm">
                {savedProfiles
                  .filter((p) => p.userId !== 'usr_owner_local')
                  .map((p) => (
                    <button
                      key={p.userId}
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ justifyContent: 'space-between' }}
                      onClick={() =>
                        triggerLogin(p.displayName, () =>
                          signInLocal({ userId: p.userId, displayName: p.displayName, email: p.email })
                        )
                      }
                    >
                      <span>{p.displayName}</span>
                      <span className="text-muted" style={{ fontWeight: 400 }}>{p.email}</span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 20, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
            {!showNewLocal ? (
              <button
                type="button"
                className="btn btn-ghost btn-block btn-sm"
                onClick={() => setShowNewLocal(true)}
              >
                <UserPlus size={15} />
                <span>Create a fresh isolated local profile</span>
              </button>
            ) : (
              <form onSubmit={handleCreateLocal} className="stack-sm">
                <div className="form-label">New Local Profile (isolated storage per FR-003)</div>
                <input
                  className="input"
                  placeholder="Your display name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
                <input
                  className="input"
                  type="email"
                  placeholder="Email (optional)"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  <input type="checkbox" checked={seedDemo} onChange={(e) => setSeedDemo(e.target.checked)} />
                  <span>Pre-populate with sample INR demo data</span>
                </label>
                <div className="row-wrap">
                  <button type="submit" className="btn btn-gold btn-sm" style={{ flex: 1 }}>
                    Create &amp; Enter
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowNewLocal(false)}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
