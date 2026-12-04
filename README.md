# Dawa Stock

Dawa Stock is a stock tracker for a small dispensary with one pharmacist. Stock is kept by batch, and every batch has its own expiry date, so the app always dispenses the batch that expires first and warns before medicine expires on the shelf. Built with NestJS, Prisma, PostgreSQL (hosted on Neon) and React.

## Features

- Stock by batch: every delivery has a batch number, a quantity and an expiry date.
- First-expiry-first-out (FEFO) dispensing, split across batches when needed. Expired stock is never dispensed.
- Dashboard: expired batches, batches expiring within 30, 60 and 90 days, and medicines below their reorder level.
- Write-offs with a recorded reason, for one batch or for all expired stock.
- A stock history in which every receive, dispense and write-off is saved and never edited.
- One account per pharmacy: the first account is created, then registration closes. Every stock route needs the JWT login.

## Run it locally

1. API: `cd api`, `npm install`, copy `.env.example` to `.env` and fill in `DATABASE_URL` (a PostgreSQL connection string) and `JWT_SECRET`.
2. Create the tables and sample stock: `npx prisma migrate dev` then `npx prisma db seed`.
3. Start the API: `npm run start:dev` (http://localhost:3000). Run the tests with `npm test`.
4. Client: `cd client`, `npm install` (or `pnpm install`), `npm run dev`, then open http://localhost:5173.
5. Demo login from the seed: `pharmacist@example.com` / `Pharmacist123!`.

## API

| Method | Path | What it does |
|---|---|---|
| GET | `/auth/status` | says whether registration is still open |
| POST | `/auth/register` | creates the first account, then returns 403 |
| POST | `/auth/login` | returns a JWT |
| GET | `/medicines?search=` | lists medicines with in-date and expired stock |
| POST, PATCH, DELETE | `/medicines`, `/medicines/:id` | manage medicines (no delete once there is stock history) |
| GET, POST | `/batches` | list stock on the shelf, or receive a delivery |
| POST | `/stock/dispense` | dispenses a quantity, first-expiry-first-out |
| POST | `/stock/write-off` | writes off one batch, with a reason |
| POST | `/stock/write-off/expired` | writes off every expired batch |
| GET | `/stock/movements` | the history, with filters and paging |
| GET | `/stock/dashboard` | expiry bands and low-stock list |

## How dispensing works

The decision is a pure function, `planDispense(batches, quantity, today)` in `api/src/stock/plan-dispense.ts`. It has no database and no clock, so it is easy to test (13 Jest tests in `plan-dispense.spec.ts`). It ignores expired and empty batches, takes from the earliest expiry first, splits across batches, and refuses with a reason if there is not enough in-date stock:

    const usable = batches
      .filter((batch) => batch.quantity > 0 && batch.expiryDate.getTime() > today.getTime())
      .sort((a, b) => a.expiryDate.getTime() - b.expiryDate.getTime() || a.id - b.id);

    for (const batch of usable) {
      if (remaining === 0) break;
      const take = Math.min(batch.quantity, remaining);
      lines.push({ batchId: batch.id, batchNumber: batch.batchNumber, quantity: take, expiryDate: batch.expiryDate });
      remaining -= take;
    }

The service then applies the plan in one database transaction. The medicine's row is locked first, so two staff members dispensing the same medicine at the same moment cannot both take the same stock:

    await tx.$queryRaw`SELECT id FROM "Medicine" WHERE id = ${dto.medicineId} FOR UPDATE`;

## Design decisions

- **Batches, not one number per medicine.** A medicine can have several batches with different expiry dates, and that is what makes expiry tracking and FEFO possible.
- **Movements are never edited.** The stock count can always be explained from the history. A correction is a new movement.
- **One pharmacist.** There are no roles. Registration closes after the first account (checked in a serializable transaction), so a stranger cannot sign up to someone's stock list.
- **Passwords** are hashed with bcrypt. The JWT secret and database URL are only in `.env`, which is never committed.

## Limits

Dawa Stock manages stock only. It gives no medical or dosage advice and makes no clinical decisions. It is a learning project, and a real deployment would have to meet the pharmacy regulations that apply, including controlled-medicine registers. The sample medicines and batches are invented.

## First run

On a brand-new install there is no account yet, so the app opens on the registration page. The first account created becomes the pharmacy's account and registration then closes, so from then on the app opens on the login page.

## Live deployment

- **Live application:** https://dawa-stock.onrender.com
- **API health check:** https://dawa-stock.onrender.com/health
- **GitHub repository:** https://github.com/devmanu-m/dawa-stock

The React frontend and NestJS backend are deployed together on Render. PostgreSQL is hosted on Neon.

## Testing

The backend includes unit tests and end-to-end (E2E) tests.

Run the unit tests:

    cd api
    npm test -- --runInBand

Run the E2E tests:

    npm run test:e2e -- --runInBand

Generate the unit-test coverage report:

    npm run test:cov -- --runInBand

The E2E test suite uses a separate test database configured through `api/.env.test`. Never point this file at the production database because the tests create and delete test records.

### Verified test results

- Unit tests: 14 passing across 2 test suites.
- E2E tests: 18 passing across 1 test suite.
- Total: 32 passing tests across 3 test suites.

The tests cover FEFO dispensing, expiry handling, insufficient stock, concurrent dispensing, authentication, stock movements, write-offs and dashboard data.


## Application screenshots

### Login

![Dawa Stock login screen](screenshots/login.png)

### Dashboard

![Dawa Stock dashboard](screenshots/dashboard.png)

### Medicines and batches

![Medicines and batches](screenshots/medicines.png)

### Stock movement history

![Stock movement history](screenshots/stock-history.png)

