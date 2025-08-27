# Multi-Tenant Platform Onboarding (NestJS + Prisma + PostgreSQL)


This project demonstrates **dynamic tenant onboarding** for a multi-tenant booking platform. The system allows multiple businesses (tenants) to use the same application while keeping their data isolated in separate schemas. Each tenant gets its own database schema containing all necessary tables for a lightweight booking platform, including customers, staff, services, bookings, payments, notifications, and business hours.


## Tenant Type
- Each tenant represents a **business or merchant** using the platform.
- Tenants are isolated at the database level via **PostgreSQL schemas**.
- Each tenant can have multiple staff members, services, and customers.
- The system supports **dynamic onboarding**, creating a new schema and initializing tables automatically for every new tenant.
- Optional **seed data** provides initial services, staff, and business hours for immediate testing.


# Quickstart
```bash
# 1) Create project & install deps
npm install


# 2) Configure your Postgres connection
cp .env.example .env
# edit .env to your local DB


# 3) Prepare Prisma (creates public.Tenant table)
npx prisma generate
npx prisma migrate dev --name init_tenants


# 4) Run API
npm run dev


# 5) Create a new tenant
curl -X POST http://localhost:3000/tenants \
-H "Content-Type: application/json" \
-d '{
"name": "Acme Salon",
"slug": "acme-salon",
"seed": true
}'


# 6) List tenants
curl http://localhost:3000/tenants


# 7) Rerun seed for a tenant (if needed)
curl -X POST http://localhost:3000/tenants/acme-salon/seed
```


---


# How to Query a Tenant Schema (Example)
```ts
// Example: get upcoming bookings for a tenant by slug
import { PrismaService } from '../common/prisma.service';


async function getUpcomingBookings(prisma: PrismaService, tenantSchema: string) {
const rows = await prisma.$queryRawUnsafe<any[]>(`
SELECT b.id, c.full_name AS customer, s.name AS service, b.starts_at, b.status
FROM "${tenantSchema}".bookings b
JOIN "${tenantSchema}".customers c ON c.id = b.customer_id
JOIN "${tenantSchema}".services s ON s.id = b.service_id
WHERE b.starts_at > NOW()
ORDER BY b.starts_at ASC
LIMIT 50;
`);
return rows;
}
```


---


# Notes & Considerations
- **Why raw SQL?** Prisma Client is schema-static. For dynamic per-tenant schemas at runtime, use `.$executeRawUnsafe`/`.$queryRawUnsafe` with fully qualified `"schema"."table"` names.
- **Idempotency:** `IF NOT EXISTS` ensures repeated onboarding calls don’t break.
- **Operational tip:** Keep a `public.tenants` table (as modeled) to look up `schemaName` by `slug` quickly.