// Quién ha iniciado sesión, comprobado en la base de datos. Solo para el servidor: páginas, layouts y Server Actions.
// En los componentes 'use client' se usa useCurrentUser, que solo sirve para decidir qué se enseña.
import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { connection } from 'next/server';
import { loginUrl } from '@/app/lib/protectedPaths';
import { auth } from './auth';

/** Solo lo que necesitan las páginas, no la fila entera */
export interface SessionUser {
    id: string;
    username: string;
    /** Nombre y, si lo tiene, apellidos */
    fullName: string;
    email: string;
    bio: string;
    image: string | null;
    isAdmin: boolean;
    /** Ha terminado el onboarding */
    onboarded: boolean;
    /** Cuándo pidió eliminar la cuenta, o null */
    deactivatedAt: Date | null;
    /** Hasta cuándo está suspendida (no puede publicar ni comentar), o null */
    suspendedUntil: Date | null;
}

/** cache: aunque la pidan varios componentes, se consulta una vez por petición */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
    // Better Auth mira la hora para saber si ha caducado, y Next solo lo permite a partir de aquí
    await connection();
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return null;
    const { user } = session;
    return {
        id: user.id,
        username: user.username ?? '',
        fullName: [user.name, user.lastName].filter(Boolean).join(' '),
        email: user.email,
        bio: user.bio ?? '',
        image: user.image ?? null,
        isAdmin: user.role === 'admin',
        onboarded: !!user.onboardedAt,
        deactivatedAt: user.deactivatedAt ?? null,
        suspendedUntil: user.suspendedUntil && user.suspendedUntil > new Date() ? user.suspendedUntil : null,
    };
});

/** Como requireUser, pero deja pasar a quien ha eliminado su cuenta: solo para la página de recuperarla */
export async function requireSession(path: string): Promise<SessionUser> {
    const user = await getSessionUser();
    if (!user) redirect(loginUrl(path));
    return user;
}

/** El usuario conectado o, si no hay, a la portada con el login abierto (y al entrar, vuelta a `path`) */
export async function requireUser(path: string): Promise<SessionUser> {
    const user = await requireSession(path);
    if (user.deactivatedAt) redirect('/recover-account');
    return user;
}

/** Como requireUser, para las páginas personales (feed, perfil, ajustes...): los admin solo usan el panel, y van a `adminPath` */
export async function requireMember(path: string, adminPath = '/admin/dashboard'): Promise<SessionUser> {
    const user = await requireUser(path);
    if (user.isAdmin) redirect(adminPath);
    return user;
}

/** Para el feed: quien no ha terminado el onboarding va primero a hacerlo */
export async function requireOnboarded(path: string): Promise<SessionUser> {
    const user = await requireMember(path);
    if (!user.onboarded) redirect('/onboarding');
    return user;
}

/** Para el onboarding: quien ya lo ha terminado va al feed */
export async function requireNotOnboarded(path: string): Promise<SessionUser> {
    const user = await requireMember(path);
    if (user.onboarded) redirect('/feed');
    return user;
}

/** Solo admin. Al resto, un 404: no se dice que ahí hay algo */
export async function requireAdmin(): Promise<SessionUser> {
    const user = await getSessionUser();
    if (!user?.isAdmin) notFound();
    return user;
}
