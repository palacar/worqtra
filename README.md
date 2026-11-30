# Fieldline

Fieldline is a multi-tenant field-service app for home repair and remodeling companies. Line Remodeling LLC is the first workspace. The same product is sold to other service companies on a monthly subscription.

A company keeps its own clients, estimates, jobs, invoices, schedule, time, and expenses. A platform master account opens those companies, suspends them, and tracks subscription status. Technicians get a phone-friendly schedule, clock, and expense form.

## Stack

- Next.js 15 (App Router) and TypeScript
- PostgreSQL and Prisma
- Auth with bcrypt passwords and an httpOnly session cookie
- Tailwind CSS and Radix-based UI primitives
- PDFKit for branded estimate and invoice PDFs

## Local setup

Requirements: Node.js 22 and PostgreSQL 16.

```bash
cp .env.example .env
# create the database, for example:
# createuser fieldline --pwprompt
# createdb -O fieldline fieldline

npm install
npx prisma migrate dev
npm run db:seed
npm run dev
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

The app treats business dates and the schedule as America/Chicago. `npm run dev` sets `TZ=America/Chicago`.

### Seed logins

Every demo account uses the password `Fieldline-demo-2026`.

| Person | Email | Role |
| --- | --- | --- |
| Carlos Palacios | carlos.palacios@fieldline.test | Platform master |
| Carlos Palacios | carlos@lineremodeling.test | Admin, Line Remodeling LLC |
| Maria Santos | maria.santos@lineremodeling.test | Manager, Line Remodeling |
| Jake Ortiz | jake.ortiz@lineremodeling.test | Technician, Line Remodeling |
| Luis Alvarez | luis.alvarez@lineremodeling.test | Technician, Line Remodeling |
| Dana Cho | dana.cho@harborlight.test | Admin, Harborlight Electric |
| Morgan Lee | morgan.lee@harborlight.test | Manager, Harborlight Electric |
| Andre Brooks | andre.brooks@harborlight.test | Technician, Harborlight Electric |

Line Remodeling is on the Pro plan and active. Harborlight Electric is on the Team plan and past due, so the two workspaces are easy to tell apart.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres connection string |
| `AUTH_SECRET` | yes | Signs the session cookie. Use at least 16 random characters |
| `NEXT_PUBLIC_APP_URL` | yes in production | Public origin used in client links, for example `https://app.example.com` |
| `STRIPE_SECRET_KEY` | no | When empty, subscriptions and client card payments stay in stub mode |
| `STRIPE_WEBHOOK_SECRET` | no | Verifies `POST /api/stripe/webhook` |
| `STRIPE_PRICE_STARTER` | no | Stripe Price id for the Starter base fee |
| `STRIPE_PRICE_STARTER_SEAT` | no | Stripe Price id for each Starter user past the included 3 |
| `STRIPE_PRICE_PRO` | no | Stripe Price id for the Pro base fee |
| `STRIPE_PRICE_PRO_SEAT` | no | Stripe Price id for each Pro user past the included 8 |
| `STRIPE_PRICE_TEAM_BASE` | no | Stripe Price id for the Team base fee |
| `STRIPE_PRICE_TEAM_SEAT` | no | Stripe Price id for every active Team user |
| `SMTP_HOST` | no | When empty, estimate and invoice email is logged as stubbed |
| `SMTP_PORT` | no | Defaults to 587 |
| `SMTP_SECURE` | no | `true` for implicit TLS |
| `SMTP_USER` / `SMTP_PASSWORD` | no | SMTP auth |
| `SMTP_FROM` | no | From address on outbound mail |

## What works

- Clients and properties, requests, estimates, jobs, invoices, and a pipeline board
- Estimates and invoices with line items, tax, percent or fixed discounts, notes, terms, and internal notes
- Statuses: draft, sent, viewed, approved, declined, expired (derived), converted, partially paid, paid, overdue (derived), void
- Convert an approved estimate into a job and into an invoice
- Branded PDF download, per company color and optional logo
- Email an estimate or invoice. Without SMTP the message is stored and the client link is shown
- Client link to view and approve or decline an estimate, and to view or pay an invoice
- Day and week schedule in Central time. Technicians only see their own visits
- Clock in and out, optionally against a job. Managers approve or reject time
- Expenses with category, vendor, optional job, receipt upload, and approval
- Books: receivables aging, payment and expense ledgers, profit and loss, profit per job
- Reports for revenue, outstanding invoices, job profitability, labor hours, and expenses by category, with date filters and CSV export
- Roles enforced on the server: Admin, Manager, Technician, and platform Master
- Company data is scoped by `companyId` on every query. A user in one company cannot load another company's records by id
- Master can create a company and its first admin, change plan, mark the subscription active, past due, or canceled, and suspend or reinstate the workspace

### Plans

| Plan | Price |
| --- | --- |
| Starter | $49 / month, 3 users included, then $8 per extra user |
| Pro | $99 / month, 8 users included, then $10 per extra user |
| Team | $149 / month plus $12 per active user |

The master screen shows the calculated monthly amount. In stub mode nothing is sent to Stripe.

### Stubbed until you add keys

- **Stripe subscriptions.** `Activate` on a company writes a local subscription and a billing event. With `STRIPE_SECRET_KEY` and the price ids set, the same button creates or updates a Stripe customer and subscription. The webhook updates status from `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_failed`.
- **Client card payments.** The public invoice page records a simulated card payment. With `STRIPE_SECRET_KEY` set, the same button opens Stripe Checkout, and the webhook (or the return URL) records the payment.
- **Email.** Without `SMTP_HOST`, send still marks the document sent and stores the message as `STUBBED`.

Uploads (logos and receipts) are stored on local disk under `storage/uploads`. That is fine on a VM with a persistent disk. Serverless hosts need a volume or object storage; the storage helpers are the place to swap that in.

## Roles

- **Master** manages tenants and billing status. The master does not open a company's clients or invoices.
- **Admin** runs the company, including team and company profile. Billing changes stay with the master.
- **Manager** runs the pipeline, schedule, approvals, books, and reports.
- **Technician** sees assigned jobs, their own schedule, their clock, and their expenses.

A suspended company can still sign in. The workspace is frozen except for the account page.

## Tests

```bash
npm test
```

The suite covers document math, plan pricing, permissions, pipeline placement, Central time, and a database test that one company cannot read another's clients, jobs, or invoices. It also checks that a technician cannot approve time or open an unassigned job, and that a suspended company cannot write.

## Deploy

Docker Compose runs Postgres and the app:

```bash
docker compose up --build
```

The container runs `prisma migrate deploy` and then `next start` on port 43123. Seed is not run in production. For a demo server, exec `npm run db:seed` once.

On a VM, set the env vars, run `npm ci`, `npx prisma migrate deploy`, and `npm run build && npm start`. Keep `storage/uploads` on a persistent disk.

Stripe webhooks should target `https://<your host>/api/stripe/webhook`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 43123 |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit and isolation tests |
| `npm run db:seed` | Replace demo data |
| `npx prisma migrate dev` | Apply schema changes locally |
