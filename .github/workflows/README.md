# Money Tracker

A responsive, royal-themed personal finance and payment tracking web application built with **React**, **TypeScript**, and **Vite**, implementing the **Money Tracker Functional Requirements Document (v1.3)**.

> **Design Direction:** Royal • Clean • Interactive • Trustworthy — Deep Navy (`#0F2043`), Royal Blue (`#1E4280`), Warm Gold (`#C9A24B`), crisp neutral surfaces, accessible labels, and responsive desktop sidebar + mobile bottom navigation.

---

## Key Features & FRD Coverage

| FRD Section | Module | Implemented Capabilities |
| :--- | :--- | :--- |
| **3.1** (FR-001–004) | Authentication & Profile | Dual-mode: instant offline Local/Demo Profile + isolated multi-profile switching + optional live **Google OAuth** (`VITE_GOOGLE_CLIENT_ID`). Stores currency (default `INR ₹`), timezone, and date format. |
| **3.2** (FR-010–014) | Dashboard Overview | Daily/weekly/monthly/custom summaries, separate **Cash-in-Hand** & **Bank Balance**, **To Receive**, **To Pay**, **Overdue**, separate **Business Profit** KPI, 7-day cash-flow chart, category breakdown donut, quick actions, and upcoming reminders. |
| **3.3** (FR-020–023) | Daily Expense Entry | Payment account selection, optional receipt image attachment & viewer, notes, edit, duplicate, and auditable soft-delete with Trash/Restore. |
| **3.4** (FR-030–033) | Daily Income & Profit | Strict terminology separation: **Income** (cash actually received) vs **Profit** (*Revenue − Cost*, never double-counted into cash balances). |
| **3.5 & 3.6** (FR-040–053) | People (Lent / Borrowed) | Person-wise receivables & payables, partial/full repayments (blocks overpayment by default), auto status (`Unsettled`, `Partially Settled`, `Settled`, derived `Overdue`), and full repayment history. |
| **3.7** (FR-060–062) | Mobile Recharge Tracking | Operator, number/nickname, validity days, auto expiry date, status (`Planned`, `Paid`, `Cancelled`, derived `Overdue`), one-click "Mark Paid", and auto expiry reminders. |
| **3.8** (FR-070–073) | Pending Payments | Shop, supplier, bill & service dues; filters by party type & status; partial/full settlement updating linked account balance atomically. |
| **3.9** (FR-080–083) | Cash & Bank Accounts | Cash-in-Hand + multiple bank accounts, paired transfers excluded from income/expense/budget totals, and account-wise history. |
| **3.10** (FR-090–093) | Daily Reminders | Today/Overdue/Upcoming/Completed tabs, repeat rules (`Daily`, `Weekly`, `Monthly`), snooze, optional browser notifications, and daily summary prompt. |
| **3.11** (FR-100–104) | Search, Filters & Reports | Combined filters, daily/monthly & category charts, receivable/payable aging report, **CSV export** (UTF-8 BOM for Excel `₹` support), and branded **PDF export** (`jsPDF` + `autoTable`). |
| **3.12** (FR-110–114) | Backup & Google Drive | Schema-versioned local JSON backup & restore with **validation + preview modal** before overwriting, plus optional **Google Drive `appDataFolder`** backup with separate OAuth consent. |
| **15** (FR-120–126) | Auto Balance & Reconciliation | **Decimal-safe integer minor-unit arithmetic** (paise/cents, zero floating-point drift), negative-balance warning/block policy, and dated **Correct Balance** adjustment entries preserving history. |
| **16** (FR-130–138) | Weekly Spending Limits | Overall + optional category-wise weekly limits, Monday/Sunday week start, configurable near-limit (`80%`) & exceeded (`100%`) thresholds, Warning-only vs Blocking mode (with optional override), and 6-week history chart. |
| **17** (FR-140–149) | Family Expense Sharing *(Preview)* | Opt-in household groups, member invites, `View Only` vs `Add Shared Expense` permissions, live member switcher simulator, sharing scopes, revoke access, and Sharing Audit Log. *(Multi-device sync requires a backend server.)* |

---

## Appendix A Demo Baseline

Signing in with **Continue with Demo Profile (INR ₹)** loads calibrated sample records matching FRD Appendix A:
- **Today's Income:** `₹5,000`
- **Today's Expenses:** `₹1,250`
- **Today's Net:** `₹3,750`
- **Cash-in-Hand:** `₹2,400`
- **Total Bank Balance:** `₹28,500` *(HDFC Primary `₹21,200` + SBI Savings `₹7,300`)*
- **To Receive (Lent):** `₹4,000`
- **To Pay (Borrowed + Shop Due):** `₹1,800`
- **Due Today:** `2 reminders`

You can reset to demo data or clear everything to start empty anytime in **Settings & Backup → Data Management**.

---

## Tech Stack

- **React 18** + **TypeScript 5** + **Vite 6**
- **Recharts** — Interactive bar & donut charts
- **Lucide React** — Consistent vector iconography
- **jsPDF** & **jspdf-autotable** — Client-side PDF report generation
- **Custom CSS Design System** (`src/styles/index.css`) — Zero runtime CSS overhead, CSS custom properties, responsive breakpoints, accessible focus states, and print stylesheet

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure Google OAuth & Drive Backup
cp .env.example .env
# Edit .env and add your VITE_GOOGLE_CLIENT_ID

# 3. Start development server
npm run dev

# 4. Typecheck & build for production
npm run build
```

---

## Optional: Enabling Google Sign-In & Google Drive Backup

By default, the app runs seamlessly offline in **Local / Demo Mode** using isolated per-user `localStorage` and JSON backup/restore.

To activate live Google Sign-In and Google Drive (`drive.appdata` private app folder) backup:
1. Open [Google Cloud Console](https://console.cloud.google.com/) and create a project.
2. Enable the **Google Drive API**.
3. Configure the **OAuth consent screen** (add `openid`, `email`, `profile`, and `https://www.googleapis.com/auth/drive.appdata` scopes).
4. Create an **OAuth 2.0 Client ID** (type: *Web application*).
5. Add your authorized JavaScript origins (e.g., `http://localhost:5173` and `https://<your-username>.github.io`).
6. Set `VITE_GOOGLE_CLIENT_ID` in `.env` (for local dev) or as a GitHub repository secret named `VITE_GOOGLE_CLIENT_ID` (for GitHub Pages deployment).

> **Note:** Google Sign-In and Google Drive permissions are requested separately per FRD Section 3.12.

---

## Deploying to GitHub & GitHub Pages

This repository includes a pre-configured **GitHub Actions workflow** (`.github/workflows/deploy.yml`) and uses `base: './'` in `vite.config.ts`, so it works cleanly on any repository name.

```bash
# Create an empty repository on GitHub, then push:
git remote add origin https://github.com/<your-username>/<your-repo>.git
git branch -M main
git push -u origin main
```

Then in your GitHub repository:
1. Go to **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Every push to `main` automatically builds and deploys the app!

---

## Project Structure

```text
money-tracker/
├── .github/workflows/deploy.yml   # GitHub Pages auto-deployment workflow
├── public/favicon.svg             # Brand favicon (Navy + Gold M)
├── src/
│   ├── components/
│   │   ├── Layout.tsx             # Responsive sidebar, topbar & mobile bottom nav
│   │   ├── Modal.tsx              # Accessible native <dialog> modal wrapper
│   │   ├── Toast.tsx              # Transient toast notifications
│   │   └── TransactionModal.tsx   # Add/Edit Expense, Income, Profit & Transfer
│   ├── context/AppContext.tsx     # Atomic ledger store, persistence & backup validator
│   ├── data/seed.ts               # Categories, empty state & Appendix A demo seed
│   ├── styles/index.css           # Royal Navy & Gold design system
│   ├── types/models.ts            # FRD logical data model TypeScript interfaces
│   ├── utils/
│   │   ├── date.ts                # Timezone-safe ISO date & week-bound helpers
│   │   ├── export.ts              # UTF-8 CSV & branded PDF report exporters
│   │   ├── googleAuth.ts          # Dual-mode Google OAuth & Drive appDataFolder client
│   │   ├── ledger.ts              # Balance, budget, status & summary engine
│   │   └── money.ts               # Decimal-safe integer minor-unit arithmetic
│   ├── views/                     # All 11 application views + Auth landing
│   ├── App.tsx
│   └── main.tsx
├── .env.example
├── .gitignore
├── index.html
├── LICENSE
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Privacy & Security Notes

- All financial values are stored locally in your browser using isolated per-profile storage keys (`money-tracker::v1::<userId>`).
- No financial data is sent to any external analytics or third-party server.
- Google Drive backups (when enabled) are stored exclusively inside the app-private `appDataFolder`, keeping them hidden from public sharing.
- Multi-user real-time Family Sharing synchronization and server-enforced row-level security require adding a backend (e.g., Firebase or Supabase) as noted in FRD Section 17.5.

---

## License

MIT — see [LICENSE](./LICENSE).
