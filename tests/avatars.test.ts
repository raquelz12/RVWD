// La foto de perfil: de dónde puede venir y cuál se borra. El almacén de Vercel es inventado
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveProfile } from '@/app/settings/actions';
import { db } from '@/db';
import { user } from '@/db/schema';
import { deleteAccountNow } from '@/lib/accountDeletion';
import { TEST_EMAIL } from './globalSetup';
import { as, authRequest, createUser, PASSWORD } from './helpers';

const { put, del } = vi.hoisted(() => ({ put: vi.fn(), del: vi.fn() }));
vi.mock('@vercel/blob', () => ({ put, del }));

const STORE = 'https://almacen.public.blob.vercel-storage.com';
const newPhoto = () => `${STORE}/avatars/${randomUUID()}.jpg`;

beforeEach(() => {
    vi.stubEnv('BLOB_READ_WRITE_TOKEN', 'de-mentira');
    put.mockReset().mockImplementation(async (path: string) => ({ url: `${STORE}/${path}` }));
    del.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

const drawPhoto = (size = 512) => sharp({ create: { width: size, height: size, channels: 3, background: '#c33' } });

async function changePhoto(content?: Uint8Array) {
    const bytes = content ?? (await drawPhoto().jpeg().toBuffer());
    const data = new FormData();
    data.set('name', 'Ana');
    data.set('bio', '');
    data.set('topSongs', JSON.stringify([null, null, null, null]));
    data.set('photo', new File([new Uint8Array(bytes)], 'foto.jpg', { type: 'image/jpeg' }));
    return saveProfile(data);
}
const photoOf = async (id: string) => (await db.select({ image: user.image }).from(user).where(eq(user.id, id)))[0]?.image;

describe('registrarse', () => {
    const signUp = (extra: object) => {
        const username = `u${randomUUID().replaceAll('-', '').slice(0, 16)}`;
        const email = `${username}${TEST_EMAIL}`;
        return { email, response: authRequest('/sign-up/email', { body: { username, name: username, email, password: PASSWORD, ...extra } }) };
    };
    const countWith = (email: string) => db.$count(user, eq(user.email, email));

    it.each([
        ['una foto', { image: newPhoto() }],
        ['un nombre larguísimo', { name: 'a'.repeat(51) }],
        ['apellidos', { lastName: 'a'.repeat(5000) }],
    ])('no se puede mandar %s', async (_what, extra) => {
        const { email, response } = signUp(extra);
        expect((await response).status).toBe(400);
        expect(await countWith(email)).toBe(0);
    });

    it('como lo manda el formulario, sí', async () => {
        const { email, response } = signUp({});
        expect((await response).status).toBe(200);
        expect(await countWith(email)).toBe(1);
    });
});

describe('cambiar la foto', () => {
    it('borra la anterior', async () => {
        const old = newPhoto();
        const who = await createUser({ image: old });
        as(who);
        expect(await changePhoto()).toEqual({});
        expect(del.mock.calls).toEqual([[old]]);
        expect(await photoOf(who.id)).not.toBe(old);
    });

    it('no borra la de otra persona, tampoco al eliminar la cuenta', async () => {
        const theirs = newPhoto();
        const [owner, thief, other] = await Promise.all([createUser({ image: theirs }), createUser({ image: theirs }), createUser({ image: theirs })]);
        as(thief);
        expect(await changePhoto()).toEqual({});
        await deleteAccountNow(other.id);
        expect(del).not.toHaveBeenCalled();
        expect(await photoOf(owner.id)).toBe(theirs);
    });

    it.each([
        `${STORE}/covers/2026-12/${randomUUID()}.jpg`,
        `https://otra-web.example/avatars/${randomUUID()}.jpg`,
        `${newPhoto()}?a=1`,
    ])('no borra lo que no es una foto de perfil nuestra: %s', async (image) => {
        as(await createUser({ image }));
        expect(await changePhoto()).toEqual({});
        expect(del).not.toHaveBeenCalled();
    });

    it('solo vale un JPEG de verdad', async () => {
        as(await createUser());
        const fakes = [
            new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new TextEncoder().encode('<script>')]),
            await drawPhoto().png().toBuffer(),
            await drawPhoto(5000).jpeg().toBuffer(),
        ];
        for (const fake of fakes) expect((await changePhoto(fake)).error).toMatch(/no vale/);
        expect(put).not.toHaveBeenCalled();
    });

    it('se guarda solo la imagen, sin lo que lleve escondido', async () => {
        as(await createUser());
        const photo = await drawPhoto(800).withExif({ IFD0: { Copyright: 'dato-oculto' } }).jpeg().toBuffer();
        expect(photo.includes('dato-oculto')).toBe(true);
        expect(await changePhoto(Buffer.concat([photo, Buffer.from('archivo-pegado')]))).toEqual({});
        const saved = put.mock.calls[0][1] as Buffer;
        expect(saved.includes('dato-oculto')).toBe(false);
        expect(saved.includes('archivo-pegado')).toBe(false);
        expect(await sharp(saved).metadata()).toMatchObject({ format: 'jpeg', width: 512, height: 512 });
    });

    it('10 al día por cuenta', async () => {
        as(await createUser());
        for (let i = 0; i < 10; i++) expect(await changePhoto()).toEqual({});
        expect((await changePhoto()).error).toMatch(/demasiadas veces/);
        expect(put).toHaveBeenCalledTimes(10);
    });
});
