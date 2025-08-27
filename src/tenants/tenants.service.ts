import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { Prisma } from '@prisma/client';


@Injectable()
export class TenantsService {
constructor(private readonly prisma: PrismaService) {}


private schemaPrefix() {
return process.env.TENANT_SCHEMA_PREFIX || 'tenant_';
}


async listTenants() {
return this.prisma.tenant.findMany({ orderBy: { createdAt: 'desc' } });
}


async createTenant(dto: CreateTenantDto) {
const schemaName = `${this.schemaPrefix()}${dto.slug}`;


// Check slug uniqueness at app level (DB has unique constraints too)
const existing = await this.prisma.tenant.findUnique({ where: { slug: dto.slug } });
if (existing) throw new BadRequestException('Slug already exists');


// 1) Create tenant row in public schema
const tenant = await this.prisma.tenant.create({
data: { name: dto.name, slug: dto.slug, schemaName },
});


// 2) Create isolated schema for this tenant
await this.createSchemaIfNotExists(schemaName);


// 3) Create tenant tables
await this.createTenantTables(schemaName);


// 4) Optional: seed defaults
if (dto.seed !== false) {
await this.seedTenantSchema(schemaName);
}


return { message: 'Tenant created', tenant };
}


async seedTenantBySlug(slug: string) {
const tenant = await this.prisma.tenant.findUnique({ where: { slug } });
if (!tenant) throw new BadRequestException('Tenant not found');
await this.seedTenantSchema(tenant.schemaName);
return { message: 'Seed completed', tenant };
}


/** Create the schema if not exists */
private async createSchemaIfNotExists(schemaName: string) {
await this.prisma.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
}

private async createTenantTables(schemaName: string) {
    const statements: string[] = [
        // customers
        `CREATE TABLE IF NOT EXISTS "${schemaName}".customers (
            id SERIAL PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT,
            phone TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        // staff
        `CREATE TABLE IF NOT EXISTS "${schemaName}".staff (
            id SERIAL PRIMARY KEY,
            full_name TEXT NOT NULL,
            email TEXT,
            phone TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        // services
        `CREATE TABLE IF NOT EXISTS "${schemaName}".services (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            duration_minutes INT NOT NULL,
            price_cents INT NOT NULL DEFAULT 0,
            currency TEXT NOT NULL DEFAULT 'USD',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        // business_hours (simple weekly schedule)
        `CREATE TABLE IF NOT EXISTS "${schemaName}".business_hours (
            id SERIAL PRIMARY KEY,
            weekday INT NOT NULL CHECK (weekday BETWEEN 0 AND 6),
            open_time TIME,
            close_time TIME
        )`,
        // bookings
        `CREATE TABLE IF NOT EXISTS "${schemaName}".bookings (
            id SERIAL PRIMARY KEY,
            customer_id INT NOT NULL REFERENCES "${schemaName}".customers(id) ON DELETE RESTRICT,
            staff_id INT REFERENCES "${schemaName}".staff(id) ON DELETE SET NULL,
            service_id INT NOT NULL REFERENCES "${schemaName}".services(id) ON DELETE RESTRICT,
            starts_at TIMESTAMPTZ NOT NULL,
            ends_at TIMESTAMPTZ NOT NULL,
            status TEXT NOT NULL DEFAULT 'confirmed', -- confirmed | cancelled | no_show | pending
            notes TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        // payments (for Stripe tracking; your app fee can be stored here)
        `CREATE TABLE IF NOT EXISTS "${schemaName}".payments (
            id SERIAL PRIMARY KEY,
            booking_id INT NOT NULL REFERENCES "${schemaName}".bookings(id) ON DELETE CASCADE,
            provider TEXT NOT NULL DEFAULT 'stripe',
            provider_payment_intent TEXT,
            amount_cents INT NOT NULL,
            currency TEXT NOT NULL DEFAULT 'USD',
            app_fee_cents INT NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'succeeded', -- requires_payment_method | requires_action | processing | succeeded | canceled | failed
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`,
        // notifications log (SMS/Email)
        `CREATE TABLE IF NOT EXISTS "${schemaName}".notifications (
            id SERIAL PRIMARY KEY,
            booking_id INT REFERENCES "${schemaName}".bookings(id) ON DELETE CASCADE,
            channel TEXT NOT NULL, -- sms | email
            template TEXT NOT NULL,
            sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            status TEXT NOT NULL DEFAULT 'sent',
            metadata JSONB
        )`,
        // indexes
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_bookings_starts_at ON "${schemaName}".bookings(starts_at)`,
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_bookings_customer ON "${schemaName}".bookings(customer_id)`,
        `CREATE INDEX IF NOT EXISTS idx_${schemaName}_payments_booking ON "${schemaName}".payments(booking_id)`

    ];

    for (const sql of statements) {
        await this.prisma.$executeRawUnsafe(sql);
    }
}



/** Seed a few rows so the tenant can log in and test immediately */
private async seedTenantSchema(schemaName: string) {
    // Insert services
    await this.prisma.$executeRawUnsafe(`
        INSERT INTO "${schemaName}".services (name, duration_minutes, price_cents, currency)
        VALUES
            ('Haircut', 30, 2500, 'USD'),
            ('Massage', 60, 6000, 'USD')
        ON CONFLICT DO NOTHING;
    `);

    // Insert staff
    await this.prisma.$executeRawUnsafe(`
        INSERT INTO "${schemaName}".staff (full_name, email, phone)
        VALUES
            ('Alex Barber', 'alex@example.com', '+10000000001'),
            ('Jamie Therapist', 'jamie@example.com', '+10000000002')
        ON CONFLICT DO NOTHING;
    `);

    // Insert business hours (Mon–Fri 09:00–17:00)
    for (let weekday = 1; weekday <= 5; weekday++) {
        await this.prisma.$executeRawUnsafe(`
            INSERT INTO "${schemaName}".business_hours (weekday, open_time, close_time)
            VALUES (${weekday}, '09:00', '17:00') ON CONFLICT DO NOTHING;
    `   );
    }
}

}