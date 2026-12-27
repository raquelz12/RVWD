// Antes de los tests: deja la base de datos como nueva, con todas las migraciones
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import { migrate } from 'drizzle-orm/neon-http/migrator';
import { testDatabaseUrl } from './database';

/** Todas las cuentas de los tests acaban así */
export const TEST_EMAIL = '@tests.invalid';

export default async function setup() {
    const sql = neon(testDatabaseUrl());
    // Otra comprobación por si las conexiones estuvieran cambiadas: con cuentas de verdad no se toca
    const [{ exists }] = await sql`select to_regclass('public.user') is not null as exists`;
    if (exists) {
        const [{ people }] = await sql`select count(*)::int as people from "user" where email not like ${`%${TEST_EMAIL}`}`;
        if (people > 0) throw new Error('La base de datos de DATABASE_URL_TEST tiene cuentas que no son de los tests. No se ha tocado nada.');
    }
    await sql`drop schema if exists drizzle cascade`;
    await sql`drop schema public cascade`;
    await sql`create schema public`;
    await migrate(drizzle({ client: sql }), { migrationsFolder: './drizzle' });
}
