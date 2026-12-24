// Nombre de usuario para quien se registra con Google: Google no da ninguno y en la base de datos es obligatorio.
// Se puede cambiar después en Ajustes.
import 'server-only';
import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { user } from '@/db/schema';
import { USERNAME_MIN_LENGTH } from '@/app/lib/accountRules';

/** Deja sitio para los números del final sin pasar del máximo */
const BASE_MAX_LENGTH = 20;

const isTaken = async (username: string) =>
    (await db.select({ id: user.id }).from(user).where(eq(user.username, username)).limit(1)).length > 0;

/** «María José» → mariajose o, si está cogido, mariajose4821 */
export async function generateUsername(firstName: string): Promise<string> {
    const clean = firstName
        .normalize('NFD')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, BASE_MAX_LENGTH);
    const base = clean.length >= USERNAME_MIN_LENGTH ? clean : 'usuario';

    if (!(await isTaken(base))) return base;
    for (let i = 0; i < 5; i++) {
        const candidate = `${base}${randomInt(1000, 10000)}`;
        if (!(await isTaken(candidate))) return candidate;
    }
    return `${base}${randomInt(10_000_000, 100_000_000)}`;
}
