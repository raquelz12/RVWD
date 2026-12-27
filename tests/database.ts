// Qué base de datos usan los tests. La vacían en cada pasada, así que no puede ser ninguna de las otras
import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

const read = (file: string): Record<string, string | undefined> => (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {});

/** En Neon, la misma puede llevar o no "-pooler" */
export const placeOf = (url: string) => {
    const { hostname, pathname } = new URL(url);
    return hostname.replace('-pooler.', '.') + pathname;
};

/** Lanza un error si falta o si es la de desarrollo o la real */
export function pickTestUrl(url: string | undefined, others: (string | undefined)[]): string {
    if (!url) throw new Error('Falta DATABASE_URL_TEST en .env.local: la conexión de la rama "tests" de Neon.');
    if (others.some((other) => other && placeOf(other) === placeOf(url))) {
        throw new Error('DATABASE_URL_TEST es la misma base de datos que la de desarrollo o la real. Los tests la vaciarían.');
    }
    return url;
}

export function testDatabaseUrl(): string {
    const local = read('.env.local');
    return pickTestUrl(process.env.DATABASE_URL_TEST || local.DATABASE_URL_TEST, [local.DATABASE_URL, read('.env.real').DATABASE_URL]);
}
