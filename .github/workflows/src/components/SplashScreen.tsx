import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';

interface SplashScreenProps {
  mode: 'opening' | 'welcome';
  displayName?: string;
  onFinish: () => void;
}

export function SplashScreen({ mode, displayName, onFinish }: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      onFinish();
      return;
    }

    const holdMs = mode === 'opening' ? 1450 : 1150;
    const exitMs = 460;

    const t1 = window.setTimeout(() => setExiting(true), holdMs);
    const t2 = window.setTimeout(() => onFinish(), holdMs + exitMs);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [mode, onFinish]);

  const firstName = displayName?.trim().split(/\s+/)[0] || '';

  return (
    <div
      className={`mt-splash ${exiting ? 'mt-splash-exit' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={mode === 'opening' ? 'Opening Money Tracker' : `Welcome back ${firstName}`}
      onClick={() => {
        if (!exiting) {
          setExiting(true);
          window.setTimeout(onFinish, 260);
        }
      }}
      title="Click to skip"
    >
      {/* Ambient drifting gold glows */}
      <div className="mt-splash-orb mt-splash-orb-1" aria-hidden="true" />
      <div className="mt-splash-orb mt-splash-orb-2" aria-hidden="true" />

      <div className="mt-splash-content">
        {mode === 'opening' ? (
          <>
            <div className="mt-emblem-wrap">
              <svg
                className="mt-emblem-svg"
                viewBox="0 0 88 88"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <rect
                  x="6"
                  y="6"
                  width="76"
                  height="76"
                  rx="20"
                  fill="rgba(23, 46, 92, 0.72)"
                />
                <rect
                  className="mt-emblem-stroke"
                  x="6"
                  y="6"
                  width="76"
                  height="76"
                  rx="20"
                  stroke="url(#mtGoldGrad)"
                  strokeWidth="2.4"
                />
                <defs>
                  <linearGradient id="mtGoldGrad" x1="0" y1="0" x2="88" y2="88" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#F3DA94" />
                    <stop offset="0.5" stopColor="#C9A24B" />
                    <stop offset="1" stopColor="#E4C16B" />
                  </linearGradient>
                </defs>
              </svg>
              <span className="mt-emblem-letter font-display">M</span>
              <span className="mt-emblem-shine" aria-hidden="true" />
            </div>

            <div className="mt-splash-brand">
              <h1 className="font-display">MONEY TRACKER</h1>
              <p>Personal Finance &amp; Payment Ledger</p>
            </div>

            <div className="mt-splash-bar" aria-hidden="true">
              <div className="mt-splash-bar-fill" />
            </div>
          </>
        ) : (
          <>
            <div className="mt-welcome-ring">
              <span className="mt-welcome-spinner" aria-hidden="true" />
              <div className="mt-welcome-check">
                <Check size={34} strokeWidth={2.8} />
              </div>
            </div>

            <div className="mt-splash-brand mt-welcome-text">
              <h1 className="font-display">
                {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
              </h1>
              <p>Opening your secure personal ledger&hellip;</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
