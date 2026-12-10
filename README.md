# Meridian Attendance — Employee Attendance Management System

Enterprise web application for employee attendance tracking, shift scheduling (including overnight shifts), leave management, immutable audit trails, and CSV/Excel/PDF reporting.

## Architecture & Stack
- **Frontend**: Angular 21 (Zoneless Standalone Components), Angular Material Icons, Tailwind CSS v4 (Light & Dark mode), Chart.js
- **Backend**: Node.js + Express.js (`/api/time`, `/api/attendance/calculate`, `/api/reports/export`, `/api/health`)
- **Database & Auth**: Firebase Firestore + Firebase Authentication (Google Sign-In) with strict Firestore Security Rules (`firestore.rules`)
- **Exports**: Server-side CSV & Excel (`.xlsx` via `exceljs`), formatted PDF reports (`jspdf` + `jspdf-autotable`)

## Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Ensure `firebase-applet-config.json` is present in the project root with your provisioned Firebase project and Firestore database ID.
3. Start the full-stack development server on port `3000`:
   ```bash
   npm run dev
   ```

## Security & Firestore Rules
- Rules are defined in `firestore.rules` and schema contracts in `firebase-blueprint.json`.
- Lint rules:
  ```bash
  npx eslint firestore.rules
  ```
- Run unit & security specification checks:
  ```bash
  npx vitest run firestore.rules.test.ts
  ```

## Production Build & Deployment
```bash
npm run build
npm run serve:ssr:app
```
