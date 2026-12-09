# OptiMind ERP Portal

**English** · [简体中文](README.zh-CN.md) · [Bahasa Melayu](README.ms.md)

OptiMind is a Final Year Project (FYP) that brings procurement, supplier fulfilment, finance and departmental budgeting into one web application. It tracks a purchase from the initial request through approval, delivery, invoicing and payment.

[Quick start](#quick-start) · [Optional integrations](#optional-integrations) · [Project documentation](#project-documentation) · [Download ZIP](https://github.com/MoeyChingWei/OptimindERP_System_Public/archive/refs/heads/main.zip)

## What you can do

- **Procurement and fulfilment** — Create and approve purchase requests and orders. Track supplier deliveries, goods received (GRN), discrepancies, inventory and reservations.
- **Finance and budgets** — Review supplier invoices, process payments, manage tax rules and track allocated, spent and reserved amounts. Departments can request budget adjustments and review historical spending.
- **AI assistant** — Use streaming chat and specialised agents for procurement, analytics, approvals, suppliers and documents. Optional integrations add image analysis and AI budget forecasts.
- **Administration and reports** — Manage users, roles and departments, review audit logs, receive in-app notifications and export PDF, Excel, CSV or JSON.

## Quick start

### 1. Install dependencies

Use Node.js 24 LTS, npm 10+, PostgreSQL 14+ and Git. Node.js 20.19+ or 22.12+ also meets the project's minimum requirements.

```sh
git clone https://github.com/MoeyChingWei/OptimindERP_System_Public.git
cd OptimindERP_System_Public
npm --prefix backend ci
npm --prefix client ci
```

If the browser download for PDF generation is blocked, set `PUPPETEER_EXECUTABLE_PATH` to the full path of an installed Chrome executable before installing dependencies and starting the backend.

### 2. Set up PostgreSQL and local configuration

Start PostgreSQL and create an empty database named `optimind_erp` using pgAdmin or `psql`. Run these commands from the repository root.

**Windows PowerShell**

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item client/.env.example client/.env
```

**macOS and Linux**

```sh
cp backend/.env.example backend/.env
cp client/.env.example client/.env
```

In `backend/.env`, replace the sample values with your own database credentials and administrator details.

```dotenv
DATABASE_URL="postgresql://postgres:<db-password>@localhost:5432/optimind_erp?schema=public"
SUPER_ADMIN_EMAIL="admin@example.com"
SUPER_ADMIN_PASSWORD="<your-admin-password>"
SUPER_ADMIN_NAME="Super Admin"
```

The core ERP runs with the optional AI, Google and mail credentials left as `""`. Keep private keys and passwords in `backend/.env`. Git ignores both local `.env` files.

### 3. Initialise the database and administrator

Run these commands against the **new empty database** to generate Prisma Client, create the schema and set up the administrator account.

```sh
cd backend
npm run prisma:generate
npx prisma db push
npm run admin:create
cd ..
```

### 4. Start the app

Open two terminals at the repository root and run one command in each.

```sh
npm --prefix backend run dev
```

```sh
npm --prefix client start
```

Open [the app at localhost:3000](http://localhost:3000) and sign in with the administrator credentials you configured. The backend runs on port `4000`. Create users and assign roles from the admin area to try workflows involving several people.

**App language.** After signing in, click the globe icon in the top-right corner and choose English, 简体中文 or Bahasa Malaysia. The app saves your preference.

## Optional integrations

Add only the credentials for the services you want to use. Use `backend/.env` for the settings below unless a row names `client/.env`. Relative credential paths start in `backend/`, so a Gmail OAuth JSON file there could be set as `secrets/google-oauth-client.json`. Restart the corresponding development server after editing its configuration.

| Feature | Configuration |
| --- | --- |
| DeepSeek chat and agents | Set `DEEPSEEK_API_KEY` in `backend/.env`. Set `DEEPSEEK_MODEL` if needed. |
| Claude adapter | Set `CLAUDE_API_KEY` in `backend/.env` if you use the adapter. |
| OpenAI image analysis | Set `VISION_PROVIDER=openai` and `OPENAI_API_KEY`. Choose a model available to your account through `VISION_MODEL`. |
| Google Cloud Vision | Set `VISION_PROVIDER=google` and provide `GOOGLE_VISION_API_KEY` or a service account JSON path in `GOOGLE_APPLICATION_CREDENTIALS`. |
| Gmail labels | Enable the Gmail API. Save your OAuth client JSON in `backend/secrets/`, set its path in `GOOGLE_OAUTH_CLIENT_FILE`, and register `http://localhost:4000/api/gmail/oauth/callback` as a redirect URI. Connect Gmail in the app settings. |
| reCAPTCHA v2 | Set the public `REACT_APP_RECAPTCHA_SITE_KEY` in `client/.env` and the matching `RECAPTCHA_SECRET` in `backend/.env` for password recovery. |
| SMTP email | Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` and `SMTP_FROM` in `backend/.env`. |

Use the [backend template](backend/.env.example) and [frontend template](client/.env.example) for exact field names. Store OAuth JSON files and tokens in `backend/secrets/`, which Git ignores.

## Build and test

```sh
npm --prefix client run build
npm --prefix client test
npm --prefix backend test
```

Backend tests need a separate PostgreSQL database. Temporarily point `DATABASE_URL` to an empty test database and run `npx prisma db push` from `backend/`. Then restore the development `DATABASE_URL` and set `TEST_DATABASE_URL` in `backend/.env`. See the [test database template](backend/.env.test.example).

## Project documentation

React, TypeScript, Ant Design and Webpack power the frontend. The Express API uses Prisma and PostgreSQL. The interface is translated through i18next.

- [Documentation index](DOCS-INDEX.md)
- [System diagrams](Diagram/README.md)
- [AI agent guide](docs/03-features/ai-agents/MULTI_AGENT_SYSTEM.md)
- [Language guide](docs/03-features/i18n/i18n-usage-guide.md)

This repository is intended for local FYP evaluation and development. Review authentication and administrator controls before using it in a shared environment.

## Licence

No separate open-source licence has been added. Contact the project owner before redistributing the work or using it commercially.
