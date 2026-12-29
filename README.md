# MNFSR Wheat Discharge System

Production web application for warehouse wheat stock, dispatch, recovery, and complaints.

## Stack

- Next.js App Router, TypeScript, Tailwind CSS
- MySQL and Prisma
- Session authentication with hashed passwords

## Phase 1 setup

1. Create a dedicated MySQL database. Do not reuse another project's database.

```sql
CREATE DATABASE mnfsr_wheat_discharge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

2. Copy `.env.example` to `.env` and set this system's own credentials.

3. Install, migrate, and seed:

```bash
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run dev
```

4. Open [http://localhost:3000](http://localhost:3000) and sign in with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` from `.env`. The first login forces a password change.

## Phase 2

Super Admin can create warehouses and assign one active admin per warehouse. Admins can view only their assigned warehouse.

## Phase 3

Warehouse setup is one-time: capacity (MT), in-charge name and phone, and opening stock. Until setup is complete, that warehouse cannot receive Stock In. Super Admin records Stock In, which adds GOOD stock and cannot exceed capacity. Stock is stored as DECIMAL kilograms with a ledger row for every change.

## Phase 4

Admin and Super Admin can record Stock Out for a setup-complete warehouse. Each Stock Out is one truck and one wheat type, deducts GOOD stock, stores private CNIC, licence, and vehicle photos, and produces a printable gate pass.

## Recovery

Admin records wheat recovered into their own warehouse. Super Admin sees new recoveries first on the Recovery tab, with a count of items still waiting for review. Good recovered bags add available stock. Damaged bags add a separate damaged count and cannot be dispatched. Recovery over capacity shows a warning and is still allowed. Each recovery is locked after submit and gets a unique recovery number.

## Complaints

A warehouse admin can raise a complaint against their Stock Out, recovery, or warehouse setup. Super Admin can review, reply, resolve, or reject it.

## Roles

- `SUPER_ADMIN`: all warehouses, stock in, recovery review, edits, voids, complaints, audit logs
- `ADMIN`: exactly one warehouse; server queries are scoped to that warehouse, including recovery

## Time

Timestamps are stored in UTC and displayed in Asia/Karachi.

## Docker deployment

The app and MySQL can run together with Docker Compose.

```bash
cp .env.docker.example .env
# Edit .env and replace every placeholder password and SESSION_SECRET.
docker compose up -d --build
```

On the deployment server, `sh deploy.sh` starts the stack. If `.env` is missing, the script creates one with generated secrets and prints the first Super Admin password.

The app still runs on port `3000` inside Docker. Nginx listens on port `80` for `wmd.mnfsr.gov.pk` and the audit alias `ndisb.gov.pk`, and forwards requests to the app. Open `http://wmd.mnfsr.gov.pk` or `http://ndisb.gov.pk` after DNS points those names to the server, or open `http://SERVER_IP`, and sign in with `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD`. The first login forces a password change. Later container restarts keep the existing Super Admin password.

Uploads and MySQL data stay in Docker volumes. `COOKIE_SECURE=false` is required while the server is reached over HTTP. Set it to `true` only after HTTPS is in front of the app.

A new push to the deployment server rebuilds and restarts the containers.
