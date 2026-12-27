// Los avisos por correo de comentarios, favs y seguidores, a quien los tenga activados en Ajustes. Solo para el servidor.
import 'server-only';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, artist, review, song, user } from '@/db/schema';
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs } from '@/db/schema/auth';
import { commentHref } from '@/app/lib/commentRules';
import type { NotificationKind } from '@/app/lib/notifications';
import { userHref } from '@/app/lib/users';
import { sendEmail } from './email';
import { hello } from './emailTemplate';
import { canEmailNotice } from './rateLimit';
import { isActive } from './users';

/** Los que provoca otra persona */
export type PersonKind = Exclude<NotificationKind, 'nuevo_disco' | 'moderacion' | 'sugerencia' | 'legal' | 'admin'>;

/** Qué casilla de Ajustes manda en cada aviso */
export const PREFERENCE: Record<PersonKind, keyof NotificationPrefs> = {
    comentario: 'comments',
    respuesta: 'comments',
    fav_review: 'favs',
    fav_comentario: 'favs',
    solicitud: 'follows',
    nuevo_seguidor: 'follows',
};

interface Text { subject: string; title: string; /** Detrás del @usuario */ did: (about: string) => string; button: string }

/** about: la música de la RVW, con su "de" delante; vacío si no se sabe */
const TEXTS: Record<PersonKind, Text> = {
    comentario: { subject: 'Han comentado tu RVW', title: 'Nuevo comentario', did: (about) => `ha comentado tu RVW${about}.`, button: 'Ver el comentario' },
    respuesta: { subject: 'Han respondido a tu comentario', title: 'Nueva respuesta', did: (about) => `ha respondido a tu comentario en la RVW${about}.`, button: 'Ver la respuesta' },
    fav_review: { subject: 'Tu RVW tiene un fav nuevo', title: 'Fav nuevo', did: (about) => `ha dado fav a tu RVW${about}.`, button: 'Ver la RVW' },
    fav_comentario: { subject: 'Tu comentario tiene un fav nuevo', title: 'Fav nuevo', did: (about) => `ha dado fav a tu comentario en la RVW${about}.`, button: 'Ver el comentario' },
    solicitud: { subject: 'Alguien quiere seguirte en RVWD', title: 'Solicitud de seguimiento', did: () => 'quiere seguirte. Tú decides si lo aceptas.', button: 'Ver la solicitud' },
    nuevo_seguidor: { subject: 'Alguien ha empezado a seguirte en RVWD', title: 'Seguidor nuevo', did: () => 'ha empezado a seguirte.', button: 'Ver su perfil' },
};

function hrefOf(type: PersonKind, username: string, reviewId?: string, commentId?: string): string {
    if (type === 'solicitud') return '/notifications';
    if (!reviewId) return userHref(username);
    return commentId ? commentHref(reviewId, commentId) : `/reviews/${reviewId}`;
}

async function findMusic(reviewId: string): Promise<string> {
    const [row] = await db.select({ name: sql<string | null>`coalesce(${album.name}, ${song.name}, ${artist.name})` }).from(review)
        .leftJoin(album, eq(album.id, review.albumId))
        .leftJoin(song, eq(song.id, review.songId))
        .leftJoin(artist, eq(artist.id, review.artistId))
        .where(eq(review.id, reviewId));
    return row?.name ? ` de «${row.name}»` : '';
}

export interface PersonNotice { userId: string; actorId: string; type: PersonKind; reviewId?: string; commentId?: string }

/** Si lo quiere y no se han mandado ya demasiados. El texto de los comentarios no va: puede ser de una cuenta privada o eliminarse */
export async function emailNotice({ userId, actorId, type, reviewId, commentId }: PersonNotice): Promise<void> {
    const people = await db
        .select({ id: user.id, username: user.username, name: user.name, email: user.email, emailVerified: user.emailVerified, prefs: user.notificationPrefs, isActive })
        .from(user).where(sql`${user.id} in (${userId}, ${actorId})`);
    const to = people.find(({ id }) => id === userId);
    const actor = people.find(({ id }) => id === actorId);
    if (!to?.isActive || !to.emailVerified || !actor?.isActive) return;
    const key = PREFERENCE[type];
    if (!(to.prefs[key] ?? DEFAULT_NOTIFICATION_PREFS[key]).email) return;
    if (!(await canEmailNotice(userId, actorId, `${type} ${commentId ?? reviewId ?? ''}`))) return;

    const { subject, title, did, button } = TEXTS[type];
    const siteUrl = process.env.BETTER_AUTH_URL ?? '';
    await sendEmail({
        to: to.email,
        subject,
        title,
        text: `${hello(to.name)} @${actor.username} ${did(reviewId ? await findMusic(reviewId) : '')}`,
        reason: 'Te escribimos porque tienes activados estos avisos por email.\nPuedes quitarlos en Ajustes > Notificaciones.',
        action: { label: button, url: `${siteUrl}${hrefOf(type, actor.username, reviewId, commentId)}` },
        settingsLink: true,
    });
}
