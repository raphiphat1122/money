# Mali Money — Income & Expense Tracker

A responsive Thai-first finance tracker built with React, TypeScript, and Vite. Uses the supplied Mali font files.

## Features in this starter
- Separate CNY and THB wallets; no automatic currency conversion.
- Income, expense, and transfer entry types.
- Create, edit, delete, search, and filter transactions.
- Monthly summaries and category breakdowns.
- Editable opening balances per currency.
- CSV export per currency.
- Local-first persistence via `localStorage`.
- Responsive layout for mobile, tablet, and desktop.

## Run locally

```bash
npm install
npm run dev
```

## Notes
This is a local prototype. Data is stored in the current browser and is not synced across devices. The next backend phase can add authenticated Cloudflare Workers + D1 without changing the currency separation rules.
