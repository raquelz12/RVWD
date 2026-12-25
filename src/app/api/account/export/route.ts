import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { account, user } from '@/db/schema';
import { getSessionUser } from '@/lib/session';

/** Descargar mis datos: lo que hay guardado de la cuenta. TODO: añadir RVWs, comentarios, favs y seguidores (paso 5) */
export async function GET() {
    const me = await getSessionUser();
    if (!me) return Response.json({ error: 'Inicia sesión para descargar tus datos.' }, { status: 401 });

    const [[row], logins] = await Promise.all([
        db.select().from(user).where(eq(user.id, me.id)),
        db.select({ provider: account.providerId }).from(account).where(eq(account.userId, me.id)),
    ]);
    const data = {
        generado: new Date(),
        cuenta: {
            usuario: row.username,
            email: row.email,
            emailConfirmado: row.emailVerified,
            formasDeEntrar: logins.map(({ provider }) => (provider === 'credential' ? 'email y contraseña' : provider)),
            fechaDeAlta: row.createdAt,
            ultimoAcceso: row.lastLoginAt,
            ultimoCambioDeUsuario: row.usernameChangedAt,
        },
        perfil: { nombre: me.fullName, biografia: row.bio, foto: row.image },
        preferencias: { privacidad: row.privacy, mostrarNombreCompleto: row.showFullName, avisos: row.notificationPrefs },
    };
    return new Response(JSON.stringify(data, null, 2), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="rvwd-${row.username}.json"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
