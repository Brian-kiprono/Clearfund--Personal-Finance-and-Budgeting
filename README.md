# Clearfund

A local-first, multi-currency personal finance and envelope budgeting platform inspired by zero-based cash budgeting principles, engineered with React, TypeScript, Vite, IndexedDB (Dexie), and a Firebase-ready synchronization architecture.

---

## 1. Project Overview
Clearfund is an offline-capable personal financial management workspace. It runs immediately in any modern browser or locally via VS Code on Windows/macOS/Linux without requiring external APIs, paid services, or cloud credentials. When you are ready to synchronize across devices, you can supply Firebase Web SDK credentials in `.env` to activate Firebase Authentication and ownership-scoped Cloud Firestore sync.

## 2. Product Vision
Help users understand their money, plan where every unit should go, track where it actually goes, and make calmer, better-informed financial decisions without fabricated numbers, deceptive charts, or invasive data collection.

## 3. Core Features
- **Financial Overview Dashboard**: Displays real-time totals calculated strictly from stored records—account balances, Ready to Assign cash, monthly income vs expenses, category spending charts, upcoming bills, and rule-based insights.
- **Multi-Currency Account Management**: Supports Cash, Checking, Savings, Credit Card, Other, and manually tracked Mobile Money (including Safaricom M-Pesa), with reconciliation workflows and archive preservation.
- **Complete Transaction Ledger**: Income, Expense, Transfer (including cross-currency transfers with explicit received amounts), Refund, and Reconciliation Adjustments, plus search, multi-filter, sorting, pagination, undoable deletion, CSV export, and validated CSV import with duplicate detection.
- **Envelope Budget Planning**: Monthly, weekly, and custom budget periods with inline category allocations, Move Money between envelopes, overspending alerts, and optional positive rollover.
- **Category Management**: Custom and default expense, income, and savings categories with group organization and color markers.
- **Recurring Payments & Income**: Daily, weekly, monthly, quarterly, annually, and custom-day schedules with upcoming timelines and duplicate-safe confirmation.
- **Savings Goals**: Target amounts, target dates, monthly pace estimates, deposits, and withdrawals tracked separately from income/expenses to prevent double-counting.
- **Cash-Flow & Projections**: Historical actual cash flow (opening balance, inflows, outflows, transfers, closing balance) cleanly separated from non-guaranteed recurring projections.
- **Reports & Analytics**: Filterable income, expense, category, monthly comparison, account, and savings reports with CSV, JSON backup, and print views.
- **Multi-Currency Precision**: Defaults to `KES` (Kenyan Shilling) and supports `USD`, `EUR`, `GBP`, `UGX`, `TZS`, `ZAR`, and `INR` using integer minor-unit arithmetic (`parseAmountToMinor`) and manual exchange rates.
- **Light, Dark & System Themes**: Complete dual-theme styling with tabular numerals (`JetBrains Mono`) for financial alignment.

## 4. Technology Stack
- **Frontend**: React 19, TypeScript (strict mode), Vite, Tailwind CSS v4, Lucide React
- **State Management**: Zustand
- **Validation**: Zod
- **Charts**: Recharts
- **Local Persistence**: IndexedDB via Dexie.js
- **Backend-Ready Layer**: Firebase Authentication + Cloud Firestore + `firestore.rules`
- **Testing**: Vitest, React Testing Library, `fake-indexeddb`, `jsdom`

## 5. Architecture Overview
Clearfund separates concerns into five distinct layers:
1. **Configuration (`src/config/`)**: Brand identity (`brand.ts`), currency definitions (`currencies.ts`), navigation (`navigation.ts`).
2. **Domain & Validation (`src/types/`, `src/validation/`)**: Strict TypeScript models with sync metadata (`id`, `ownerId`, `createdAt`, `updatedAt`, `deletedAt`, `syncStatus`, `version`) and Zod schemas.
3. **Pure Financial Engine (`src/engine/`)**: Zero-React business logic for integer minor-unit math, timezone-safe `YYYY-MM-DD` date arithmetic, account balances, envelope budgets, rollovers, recurring schedules, goals, cash flow, insights, CSV, and JSON backups.
4. **Persistence & Repositories (`src/db/`, `src/repositories/`)**: `WorkspaceRepositories` interfaces decoupled from Dexie local implementations and the Firestore sync adapter.
5. **State & UI (`src/store/`, `src/components/`, `src/pages/`)**: Zustand store and lazy-loaded workspace pages.

## 6. Folder Structure
```text
├── .env.example
├── .gitignore
├── firebase-blueprint.json
├── firestore.rules
├── index.html
├── LICENSE
├── netlify.toml
├── package.json
├── tsconfig.json
├── vercel.json
├── vite.config.ts
├── vitest.config.ts
└── src/
    ├── App.tsx
    ├── main.tsx
    ├── index.css
    ├── config/
    ├── db/
    ├── engine/
    ├── pages/
    ├── repositories/
    │   ├── local/
    │   └── firebase/
    ├── store/
    ├── test/
    ├── types/
    ├── utils/
    └── validation/
```

## 7. Prerequisites (Windows / VS Code)
- **Node.js**: v20.11+ or v22+ (includes `npm`)
- **VS Code**: Recommended with TypeScript and Tailwind CSS IntelliSense extensions
- **Git**: Optional, for pushing to GitHub

## 8. Installation Instructions
1. Open the project folder in **Visual Studio Code**.
2. Open the integrated terminal (`Ctrl + \``).
3. Install dependencies:
   ```bash
   npm install
   ```

## 9. Local Development Instructions
Start the local development server on port `3000`:
```bash
npm run dev
```
Open `http://localhost:3000` in your browser. No `.env` file or Firebase project is required to run locally.

## 10. Environment Variables
Copy `.env.example` to `.env` only when activating optional Firebase cloud sync:
- `VITE_FIREBASE_API_KEY`: Firebase Web API key
- `VITE_FIREBASE_AUTH_DOMAIN`: Firebase Auth domain (`<project>.firebaseapp.com`)
- `VITE_FIREBASE_PROJECT_ID`: Firebase project ID
- `VITE_FIREBASE_STORAGE_BUCKET`: Optional storage bucket
- `VITE_FIREBASE_MESSAGING_SENDER_ID`: Messaging sender ID
- `VITE_FIREBASE_APP_ID`: Firebase Web App ID
- `VITE_FIREBASE_FIRESTORE_DATABASE_ID`: Firestore database ID (defaults to `(default)`)

> **Security**: Never commit `.env` files or place Firebase Admin private keys in `VITE_*` variables.

## 11. Local Database & Data Persistence
Clearfund uses **IndexedDB** via **Dexie.js** (`clearfund_local_db`) as its primary local database. Accounts, transactions, budget periods, envelope allocations, recurring rules, savings goals, contributions, exchange rates, and preferences survive browser refreshes and restarts. `localStorage` is not used as the financial ledger.

## 12. Authentication Setup
- **Without Firebase configured**: Clearfund runs in **Local-Only Workspace Mode**. It never pretends local mode is server-verified authentication and never stores passwords in IndexedDB or `localStorage`.
- **With Firebase configured**: Clicking the workspace card in the bottom-left sidebar opens real Firebase Email/Password, Password Reset, and Google Sign-In flows (`src/repositories/firebase/authService.ts`).

## 13. Firebase Configuration & Firestore Setup
1. Create a Firebase project in the Firebase Console.
2. Enable **Authentication** (Email/Password and/or Google provider).
3. Create a **Cloud Firestore** database.
4. Register a Web App and copy the public config keys into `.env`.
5. Deploy `firestore.rules` using the Firebase CLI:
   ```bash
   firebase deploy --only firestore:rules
   ```

## 14. Security Rules
`firestore.rules` enforces default-deny globally and scopes all reads/writes strictly to `/users/{userId}/...` where `request.auth != null && request.auth.uid == userId`, validating `ownerId`, document IDs, string bounds, and integer minor-unit fields. Review and test rules against your Firebase project before broad public deployment.

## 15. Testing Instructions
Run the TypeScript compiler check and full Vitest suite:
```bash
npm run lint
npm test
```

## 16. Production Build Instructions
```bash
npm run build
npm run preview
```
Outputs static production assets into `dist/`.

## 17. Vercel Deployment
`vercel.json` is preconfigured with SPA rewrites, immutable asset caching, and security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
1. Push repository to GitHub.
2. Import repository in Vercel (Framework Preset: Vite, Output Directory: `dist`).
3. Optionally add `VITE_FIREBASE_*` environment variables in Vercel Project Settings.

## 18. Netlify Deployment
`netlify.toml` is preconfigured with `npm run build`, `dist` publish directory, SPA `200` fallback redirect, and security headers.
1. Push repository to GitHub.
2. Connect repository in Netlify and deploy directly.

## 19. GitHub Setup
`.gitignore` excludes `node_modules/`, `dist/`, `.env*` (except `.env.example`), logs, and coverage artifacts.
```bash
git init
git add .
git commit -m "Initial Clearfund release"
```

## 20. Troubleshooting
- **Port 3000 busy**: Stop other dev servers on port 3000 or pass `--port=3001`.
- **IndexedDB blocked in private browsing**: Ensure browser storage is enabled for `localhost`.
- **TypeScript check errors**: Run `npm run lint` to inspect strict type diagnostics.

## 21. Known Limitations
- Browser IndexedDB is sandboxed per origin by your browser, not hardware-encrypted at rest; export periodic JSON backups from **Settings**.
- Automated M-Pesa Daraja / Open Banking feeds are not active without authorized server-side credentials.
- In-app notifications evaluate locally while the app is open; background push notifications require a server worker and user permission.

## 22. Future Integration Instructions
- **M-Pesa (Safaricom Daraja)**: Implement a dedicated backend proxy endpoint that verifies OAuth/webhook signatures before writing imported transactions—never collect user PINs in the frontend.
- **Exchange-Rate Providers**: Connect a server-side currency API into `ExchangeRateRepository` with explicit `effectiveDate` timestamps.

## 23. Privacy & Security Notes
- Zero advertising trackers, zero third-party analytics, and zero unconsented external transmission of financial records.
- Financial calculations use exact integer minor units (`amountMinor`) to prevent IEEE-754 floating-point drift.
- CSV export neutralizes spreadsheet formula prefixes (`=`, `+`, `@`).

## 24. License
MIT License — see [LICENSE](./LICENSE).
