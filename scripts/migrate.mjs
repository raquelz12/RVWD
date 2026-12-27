// Aplica las migraciones que falten.
//   npm run db:migrate        la base de datos de desarrollo (.env.local)
//   npm run db:migrate:real   la de la web publicada (.env.real); enseña lo que falta y pide confirmación
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { parseEnv } from 'node:util';
import { neon } from '@neondatabase/serverless';

const isReal = process.argv.includes('--real');

function stop(message) {
    console.error(message);
    process.exit(1);
}

const readUrl = (file) => (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')).DATABASE_URL : undefined);

/** Qué base de datos es. En Neon, la misma puede llevar o no "-pooler" */
function placeOf(url, file) {
    try {
        const { hostname, pathname } = new URL(url);
        return hostname.replace('-pooler.', '.') + pathname;
    } catch {
        return stop(`La DATABASE_URL de ${file} no es una dirección válida.`);
    }
}

const realUrl = readUrl('.env.real');
const localUrl = process.env.DATABASE_URL || readUrl('.env.local');
const [url, file] = isReal ? [realUrl, '.env.real'] : [localUrl, '.env.local'];
if (!url) stop(`Falta DATABASE_URL en ${file} (ver .env.example).`);
const place = placeOf(url, file);

if (localUrl && realUrl && placeOf(localUrl, '.env.local') === placeOf(realUrl, '.env.real')) {
    stop('.env.local y .env.real apuntan a la misma base de datos. En .env.local va la de desarrollo.');
}

/** Las que no están apuntadas en la base de datos. drizzle-kit las distingue por su fecha */
async function findPending() {
    const { entries } = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'));
    const sql = neon(url);
    const [{ found }] = await sql`select to_regclass('drizzle.__drizzle_migrations') is not null as found`;
    if (!found) return entries;
    const [{ last }] = await sql`select coalesce(max(created_at), 0)::float8 as last from drizzle.__drizzle_migrations`;
    return entries.filter(({ when }) => when > last);
}

if (isReal) {
    const pending = await findPending();
    if (pending.length === 0) {
        console.log('La base de datos real ya está al día.');
        process.exit(0);
    }
    console.log(`Base de datos REAL: ${place}\nFaltan:\n${pending.map(({ tag }) => `  ${tag}`).join('\n')}`);
    if (!process.stdin.isTTY) stop('Hay que confirmarlo a mano, en una terminal.');
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await terminal.question('Escribe "aplicar" para continuar: ');
    terminal.close();
    if (answer.trim().toLowerCase() !== 'aplicar') stop('No se ha aplicado nada.');
}

// drizzle.config.ts no cambia una DATABASE_URL que ya esté puesta
const { status } = spawnSync(process.execPath, ['node_modules/drizzle-kit/bin.cjs', 'migrate'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
});
process.exit(status ?? 1);
