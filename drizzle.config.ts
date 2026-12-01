// Configuración de drizzle-kit: genera las migraciones SQL a partir del esquema y las aplica.
import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

// Lee .env.local igual que Next
loadEnvConfig(process.cwd());

export default defineConfig({
    dialect: 'postgresql',
    schema: './src/db/schema/index.ts',
    out: './drizzle',
    casing: 'snake_case',
    dbCredentials: {
        url: process.env.DATABASE_URL ?? '',
    },
    strict: true,
    verbose: true,
});
