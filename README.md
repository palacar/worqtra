# Worqtra

Worqtra is a multi-tenant field-service app for home repair and remodeling companies. Line Remodeling LLC is the first workspace. The same product is sold to other service companies on a monthly subscription.

A company keeps its own clients, estimates, jobs, invoices, schedule, time, and expenses. Office staff can convert a request to a quote, share that client's portal link, and convert a quote to a job before or after the client signs. The client portal lets that one client review quotes, sign or decline, message the office, see jobs, and open invoice pay links. A platform master account opens those companies, suspends them, and tracks subscription status. Technicians get a phone-friendly schedule, clock, and expense form.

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
# createuser worqtra --pwprompt
# createdb -O worqtra worqtra

npm install
npx prisma migrate dev
SEED_RESET=true npm run db:seed
npm run dev
```

Open [http://127.0.0.1:43123](http://127.0.0.1:43123).

The app treats business dates and the schedule as America/Chicago. `npm run dev` sets `TZ=America/Chicago`.

### Seed logins

Every demo account uses the password `Worqtra-demo-2026`.

| Person | Email | Role |
| --- | --- | --- |
| Carlos Palacios | carlos.palacios@worqtra.test | Platform master |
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
| `NEXT_PUBLIC_APP_URL` | no on Render | Public origin used in client links. Production uses `https://app.worqtra.com`. If it is empty, the app uses `RENDER_EXTERNAL_URL` |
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
| `UPLOADS_DIR` | no | Directory for logos and receipts. Defaults to `storage/uploads` |
| `SEED_DEMO` | no | When `true`, the Render start script loads demo data into an empty database |
| `OPENAI_API_KEY` | no | When set, Spanish technicians can see translated job descriptions and field notes |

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
- Technicians can switch the app between English and Español. The choice is saved on their account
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

Uploads (logos and receipts) are stored under `UPLOADS_DIR`, which defaults to `storage/uploads`. That directory must be a persistent disk in production.

## Roles

- **Master** manages tenants and billing status. The master does not open a company's clients or invoices.
- **Admin** runs the company, including team and company profile. Billing changes stay with the master.
- **Manager** runs the pipeline, schedule, approvals, books, reports, and the company email templates.
- **Technician** sees assigned jobs, their own schedule, their clock, and their expenses.

A suspended company can still sign in. The workspace is frozen except for the account page.

## Tests

```bash
npm test
```

The suite covers document math, plan pricing, permissions, pipeline placement, Central time, and a database test that one company cannot read another's clients, jobs, or invoices. It also checks that a technician cannot approve time or open an unassigned job, and that a suspended company cannot write.

## Deploy

### Render

`render.yaml` is a Blueprint for a web service named `worqtra`, a Postgres database named `worqtra-db`, and a static marketing site named `worqtra-marketing` published from `marketing/`. The marketing site is meant for `worqtra.com` and `www.worqtra.com`. The staff app stays on `app.worqtra.com`.

The web service uses the paid compute plan `0.5c-512mb` (the current Starter plan). Render persistent disks, and the `preDeployCommand` that runs migrations, are available only on paid web services. A free web service cannot keep uploaded logos and receipts across deploys.

The Blueprint attaches a 5 GB disk at `/var/data/uploads` and sets `UPLOADS_DIR` to that path. A disk keeps the service on one instance and turns off zero-downtime deploys.

On each deploy, `preDeployCommand` runs `prisma migrate deploy`. The start script runs the same migration again, then starts Next on `0.0.0.0` and `PORT`.

`SEED_DEMO` is `true` in the Blueprint, so the first deploy loads the demo companies and logins. The seed runs only when the database has no users, so a redeploy does not wipe production data. Set `SEED_DEMO` to `false` after that first deploy if you do not want the start script to check for an empty database. To replace local demo data, run `SEED_RESET=true npm run db:seed`.

`AUTH_SECRET` is generated by Render. `DATABASE_URL` comes from `worqtra-db`. The Blueprint sets `NEXT_PUBLIC_APP_URL` to `https://app.worqtra.com` and declares that custom domain on the web service. Point a CNAME for `app` at the service's `onrender.com` host, then verify the domain in Render so TLS can be issued. If `NEXT_PUBLIC_APP_URL` is empty, the app falls back to `RENDER_EXTERNAL_URL`.

Stripe and SMTP variables are optional and start unset. Leave them blank to keep billing and email in stub mode.

After the service is live, point Stripe webhooks at `https://<your host>/api/stripe/webhook`. The health check is `GET /api/health`.

### Docker and a VM

Docker Compose runs Postgres and the app:

```bash
docker compose up --build
```

The container runs `prisma migrate deploy` and then `next start`. It listens on `PORT`, which defaults to 43123. Seed is not run automatically.

On a VM, set the env vars, run `npm ci`, `npx prisma migrate deploy`, and `npm run build && npm start`. Keep `UPLOADS_DIR` on a persistent disk.

Stripe webhooks should target `https://<your host>/api/stripe/webhook`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 43123 |
| `npm run build` / `npm start` | Production build and server |
| `npm test` | Unit and isolation tests |
| `npm run db:seed` | Load demo data only when the database has no users |
| `SEED_RESET=true npm run db:seed` | Replace local demo data |
| `npx prisma migrate dev` | Apply schema changes locally |
