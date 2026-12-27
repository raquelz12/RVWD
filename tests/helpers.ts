import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { db } from '@/db';
import { account, album, artist, user } from '@/db/schema';
import { auth } from '@/lib/auth';
import { TEST_EMAIL } from './globalSetup';
import { setRequestHeaders } from './stubs/next-headers';

export const PASSWORD = 'Clave-de-prueba-1';
const ORIGIN = 'http://localhost:3000';
let hashed: Promise<string> | undefined;

/** Una conexión distinta cada vez, para que los límites de un test no afecten a otro */
export const newIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 254) + 1).join('.')}`;

export interface TestUser { id: string; username: string; email: string; cookie: string }

export const authRequest = (path: string, { body, cookie, ip = newIp() }: { body?: object; cookie?: string; ip?: string | null } = {}) =>
    auth.handler(new Request(`${ORIGIN}/api/auth${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { origin: ORIGIN, 'content-type': 'application/json', ...(ip && { 'x-forwarded-for': ip }), ...(cookie && { cookie }) },
        body: body && JSON.stringify(body),
    }));

export const login = (username: string, password = PASSWORD, ip?: string) => authRequest('/sign-in/username', { body: { username, password }, ip });

const cookieOf = (response: Response) => response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

/** Una cuenta con el email confirmado y la sesión abierta de verdad */
export async function createUser(values: Partial<typeof user.$inferInsert> = {}): Promise<TestUser> {
    const id = randomUUID();
    const username = `u${id.replaceAll('-', '').slice(0, 16)}`;
    const email = `${username}${TEST_EMAIL}`;
    await db.insert(user).values({ id, username, displayUsername: username, name: username, email, emailVerified: true, onboardedAt: new Date(), ...values });
    await db.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await (hashed ??= hashPassword(PASSWORD)) });
    const response = await login(username);
    if (!response.ok) throw new Error(`No se ha podido entrar: ${response.status} ${await response.text()}`);
    return { id, username, email, cookie: cookieOf(response) };
}

/** Lo que venga después lo hace esa persona; null, alguien sin sesión */
export function as(who: TestUser | null, ip = newIp()): void {
    setRequestHeaders({ 'x-forwarded-for': ip, ...(who && { cookie: who.cookie }) });
}

export async function createAlbum(): Promise<string> {
    const [{ id: artistId }] = await db.insert(artist).values({ mbid: randomUUID(), name: 'Artista de prueba' }).returning({ id: artist.id });
    const [{ id }] = await db.insert(album).values({ mbid: randomUUID(), artistId, name: 'Disco de prueba' }).returning({ id: album.id });
    return id;
}
