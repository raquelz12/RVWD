// El enlace del correo para recuperar una cuenta eliminada. Caduca y vale una sola vez. Solo para el servidor.
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { user, verification } from '@/db/schema';
import { RECOVERY_LINK_SECONDS } from '@/app/lib/accountRules';
import { reopenAccount } from './accountDeletion';
import { sendEmail } from './email';

const PREFIX = 'recover-account:';
/** Entre un correo y el siguiente */
const RESEND_MS = 60_000;

/** En la base de datos solo se guarda la huella: con ella no se puede reconstruir el enlace */
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Manda el enlace; los anteriores dejan de valer. Si acaba de mandar uno, no manda otro */
export async function sendRecoveryLink(owner: { id: string; email: string; username: string }): Promise<void> {
    const identifier = PREFIX + owner.id;
    const recent = await db.$count(verification, and(eq(verification.identifier, identifier), gt(verification.createdAt, new Date(Date.now() - RESEND_MS))));
    if (recent > 0) return;
    const token = randomBytes(32).toString('base64url');
    const value = hash(token);
    await db.batch([
        db.delete(verification).where(eq(verification.identifier, identifier)),
        db.insert(verification).values({ id: crypto.randomUUID(), identifier, value, expiresAt: new Date(Date.now() + RECOVERY_LINK_SECONDS * 1000) }),
    ]);
    try {
        await sendEmail({
            to: owner.email,
            subject: 'Recupera tu cuenta de RVWD',
            title: 'Recupera tu cuenta',
            text: `Has pedido recuperar tu cuenta @${owner.username}. Todo volverá a estar como antes de eliminarla.\n\nEl enlace caduca en 1 hora.`,
            reason: 'Te escribimos porque han pedido recuperar tu cuenta.\nSi no has sido tú, cambia tu contraseña: alguien ha entrado con ella.',
            action: { label: 'Recuperar mi cuenta', url: `${process.env.BETTER_AUTH_URL}/recover-link?token=${token}` },
        });
    } catch (error) {
        // Para que pueda volver a pedirlo sin esperar
        await db.delete(verification).where(eq(verification.value, value));
        throw error;
    }
}

const isValid = (token: string) => and(eq(verification.value, hash(token)), gt(verification.expiresAt, new Date()));
const ownerOf = (identifier: string) => (identifier.startsWith(PREFIX) ? identifier.slice(PREFIX.length) : null);

/** El @usuario de un enlace que todavía vale, o null */
export async function findRecovery(token: string): Promise<string | null> {
    const [link] = await db.select({ identifier: verification.identifier }).from(verification).where(isValid(token));
    const userId = link && ownerOf(link.identifier);
    if (!userId) return null;
    const [owner] = await db.select({ username: user.username }).from(user).where(and(eq(user.id, userId), isNotNull(user.deactivatedAt)));
    return owner?.username ?? null;
}

/** Gasta el enlace y reabre la cuenta. false si ya no valía */
export async function redeemRecovery(token: string): Promise<boolean> {
    const [link] = await db.delete(verification).where(isValid(token)).returning({ identifier: verification.identifier });
    const userId = link && ownerOf(link.identifier);
    if (!userId) return false;
    await reopenAccount(userId);
    return true;
}
