// npm test: prueba permisos, límites y accesos contra la base de datos de tests (DATABASE_URL_TEST en .env.local)
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { testDatabaseUrl } from './tests/database';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
    resolve: {
        alias: [
            { find: /^@\//, replacement: at('./src/') },
            // Lo que solo existe dentro de Next
            { find: 'server-only', replacement: at('./tests/stubs/empty.ts') },
            { find: /^next\/(headers|cache|navigation)(\.js)?$/, replacement: at('./tests/stubs/next-$1.ts') },
            { find: /^next\/server(\.js)?$/, replacement: at('./tests/stubs/next-server.ts') },
        ],
    },
    test: {
        include: ['tests/**/*.test.ts'],
        globalSetup: './tests/globalSetup.ts',
        setupFiles: './tests/setup.ts',
        // Para que Better Auth también use los de arriba
        server: { deps: { inline: [/better-auth/] } },
        testTimeout: 30_000,
        hookTimeout: 60_000,
        env: {
            DATABASE_URL: testDatabaseUrl(),
            BETTER_AUTH_SECRET: 'solo-para-los-tests-0123456789abcdef',
            BETTER_AUTH_URL: 'http://localhost:3000',
            CRON_SECRET: 'clave-de-tests',
            // Ni correos ni archivos de verdad
            SMTP_USER: '', SMTP_PASSWORD: '', BLOB_READ_WRITE_TOKEN: '', BLOB_STORE_ID: '', GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '',
        },
    },
});
